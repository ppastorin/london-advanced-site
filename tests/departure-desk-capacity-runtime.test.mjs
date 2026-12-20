// Local-only smoke test of the actual Durable Object RPC and SQLite runtime;
// all external transport requests are intercepted by Miniflare.
import { test } from 'node:test';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

test('actual Workers RPC and SQLite enforce global cache coalescing, quota and restart persistence', { timeout: 60000 }, async () => {
const bundle = await build({
  stdin: { contents: `export {DepartureDeskTransport} from './worker/departure-desk/durable-transport.mjs';
    export default { async fetch(r,e) {
      const u=new URL(r.url), kind=u.searchParams.get('kind'), id=u.searchParams.get('id');
      const group=kind.startsWith('rail-')?'rail':'tfl';
      return Response.json(await e.LA_DD_TRANSPORT.getByName('departure-desk-'+group+'-v1').snapshot(kind,id));
    }};`, resolveDir: process.cwd(), loader: 'js' },
  bundle: true, format: 'esm', platform: 'neutral', external: ['cloudflare:workers'], write: false
});
const dir = await mkdtemp(path.join(tmpdir(), 'dd-real-do-'));
let calls = 0;
const opts = convertV4MiniflareOptions({
  name: 'departure-desk-runtime-validation',
  modules: true, script: bundle.outputFiles[0].text, compatibilityDate: '2026-09-10', // Pinned local workerd supports this date; production date remains unchanged.
  resourcePersistencePath: dir,
  durableObjects: { LA_DD_TRANSPORT: { className: 'DepartureDeskTransport', useSQLite: true } },
  bindings: { LA_RDM_BOARD_KEY: 'mock-board', LA_RDM_DETAILS_KEY: 'mock-detail', LA_TFL_APP_KEY: 'mock-tfl', LA_DD_RAIL_PER_HOUR: '3' },
  outboundService: async request => {
    calls++;
    const u = new URL(request.url);
    assert.ok(u.hostname === 'api1.raildata.org.uk' || u.hostname === 'api.tfl.gov.uk');
    return Response.json({ trainServices: [], generatedAt: '2026-12-20T12:00:00Z' });
  }
});
let mf;
try {
  mf = new Miniflare(opts); await mf.ready;
  const read = async (kind,id) => {
    const r = await mf.dispatchFetch('http://localhost/?kind='+encodeURIComponent(kind)+'&id='+encodeURIComponent(id));
    return r.json();
  };
  const same = await Promise.all(Array.from({ length: 20 }, () => read('rail-board','CLJ')));
  assert.ok(same.every(x => x.ok && x.expiresAt === same[0].expiresAt)); assert.equal(calls,1);
  assert.ok((await read('rail-detail','a')).ok); assert.ok((await read('rail-detail','b')).ok);
  assert.equal((await read('rail-board','WAT')).code,'source_rate_limited'); assert.equal(calls,3);
  assert.ok((await read('tube-arrivals','940GZZLUBST')).ok); assert.equal(calls,4);
  console.log('PASS actual runtime RPC, SQLite reservations, 20 clients share one upstream request, cross-product cap, independent TfL');
  await mf.dispose(); mf = new Miniflare(opts); await mf.ready;
  assert.equal((await read('rail-board','CLJ')).code,'source_rate_limited'); assert.equal(calls,4);
  console.log('PASS persisted SQLite counters survive full runtime restart');
} finally { await mf?.dispose(); await rm(dir, { recursive: true, force: true }); }
});

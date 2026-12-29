import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tramStops } from '../departure-desk/tram-stops.mjs';
import { handleDepartureDesk } from '../worker/departure-desk/index.mjs';
import { createProviders, transportRequest } from '../worker/departure-desk/providers.mjs';

const base = 'https://www.londonadvanced.com/api/account/departure-desk/';
const station = '940GZZCRECR';
const selection = { mode: 'tram', station, name: 'East Croydon' };
const authenticate = async () => Response.json({ member: { profile: { state: 'active' } } });

test('active members can select all 39 tram stops, with the same allowlist used by the catalogue and board', async () => {
  const calls = [];
  const providers = { tubeStations: async () => [], tram: async selection => {
    calls.push(selection);
    return { ...selection, rows: [] };
  } };
  const request = (path, auth = authenticate) => handleDepartureDesk(new Request(base + path), {}, { authenticate: auth, providers });
  const { tram } = await (await request('catalogue')).json();
  assert.deepEqual(tram, tramStops);
  assert.equal(tram.length, 39);
  assert.equal(new Set(tram.map(stop => stop.id)).size, 39);
  for (const stop of tram) assert.equal((await request('board?mode=tram&station=' + stop.id)).status, 200);
  assert.equal((await request('board?mode=tram&station=9400ZZCRECR1')).status, 400);
  assert.equal((await request('board?mode=tram&station=' + station + '&direction=inbound')).status, 400);
  assert.equal((await request('board?mode=tram&station=' + station, async () => Response.json({ member: null }))).status, 401);
  assert.equal(calls.length, 39);
});

test('shared tram predictions include both platform and station NaPTAN IDs and skip the timetable when available', async () => {
  const now = Date.parse('2026-12-29T21:30:00Z');
  const calls = [];
  const prediction = (id, naptanId, destinationName, minutes) => ({
    id, naptanId, destinationName, lineId: 'tram', expectedArrival: new Date(now + minutes * 60000).toISOString()
  });
  const binding = { getByName(name) {
    assert.equal(name, 'departure-desk-tfl-v1');
    return { async snapshot(kind, id) {
      calls.push([kind, id]);
      return { ok: true, expiresAt: now + 30000, value: [
        prediction('elsewhere', '940GZZCRSAN', 'Wimbledon Tram Stop', 1),
        prediction('west', '9400ZZCRECR1', 'Wimbledon Tram Stop', 2),
        prediction('east', station, 'New Addington Tram Stop', 4),
        prediction('expired', '9400ZZCRECR2', 'Elmers End Tram Stop', -1)
      ] };
    } };
  } };
  const providers = createProviders({ LA_DD_TRANSPORT: binding }, { now: () => now, cache: null });
  const board = await providers.tram(selection);
  assert.deepEqual(calls, [['tram-arrivals', 'all']]);
  assert.deepEqual(board.rows.map(row => row.destination), ['Wimbledon', 'New Addington']);
  assert.equal(board.scheduled, undefined);
});

test('a terminus can show TfL scheduled times through midnight when the other direction has no timetable', async () => {
  const now = Date.parse('2026-12-29T23:58:00Z');
  const calls = [];
  const providers = createProviders({}, { now: () => now, cache: null, fetchImpl: async input => {
    const url = new URL(input);
    calls.push(url.pathname + url.search);
    if (url.pathname.endsWith('/Arrivals')) return Response.json([]);
    if (url.searchParams.get('direction') === 'outbound') return new Response(null, { status: 404 });
    return Response.json({ timetable: { routes: [{
      stationIntervals: [{ id: '0', intervals: [{ stopId: '940GZZCRSAN' }, { stopId: '940GZZCRBEK' }] }],
      schedules: [{ name: 'Daily', knownJourneys: [
        { hour: '23', minute: '59', intervalId: 0 }, { hour: '24', minute: '09', intervalId: 0 },
        { hour: '23', minute: '45', intervalId: 0 }, { hour: '05', minute: '25', intervalId: 0 }
      ] }]
    }] } });
  } });
  const board = await providers.tram(selection);
  assert.equal(board.scheduled, true);
  assert.deepEqual(board.rows.map(row => [row.scheduled, row.destination]), [['23:59', 'Beckenham Junction'], ['00:09', 'Beckenham Junction']]);
  assert.deepEqual(calls, ['/Line/tram/Arrivals', '/Line/tram/Timetable/940GZZCRECR?direction=inbound', '/Line/tram/Timetable/940GZZCRECR?direction=outbound']);
  assert.throws(() => transportRequest({}, 'tram-timetable', station + ':https://example.com'), /source_unavailable/);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acknowledgeAlerts, budgetsFor, capacityStatus, freshState, reserveRequest, SnapshotCache } from '../worker/departure-desk/capacity.mjs';
import { TransportCoordinator } from '../worker/departure-desk/coordinator.mjs';
import { createProviders, transportRequest } from '../worker/departure-desk/providers.mjs';
import { handleDepartureDesk } from '../worker/departure-desk/index.mjs';
import siteWorker from '../worker/index.mjs';

const origin='https://www.londonadvanced.com';
const base=origin+'/api/account/departure-desk/';
const begin=Date.parse('2026-12-20T12:00:00Z');
const auth=async()=>Response.json({member:{profile:{state:'active'}}});
const anonymous=async()=>Response.json({member:null});
const env={LA_RDM_BOARD_KEY:'mock-board',LA_RDM_DETAILS_KEY:'mock-detail',LA_TFL_APP_KEY:'mock-tfl',CONTACT_SENDER:'alerts@example.test',CONTACT_DESTINATION:'owner@example.test'};
const logger={log(){},warn(){},error(){}};
const item=(id,platform)=>({serviceID:id,destination:[{locationName:'Waterloo'}],std:'18:27',etd:'On time',platform});
function store(){
 const data=new Map();
 return {data,confirmed:0,read(g){return structuredClone(data.get(g)||freshState());},update(g,f){const s=this.read(g),v=f(s);data.set(g,structuredClone(s));return v;},async sync(){this.confirmed++;}};
}
function mockTransport(s, overrides={}){
 let now=begin;
 const requests=[],emails=[],jobs=[];
 const config={...env,CONTACT_EMAIL:{async send(message){emails.push(message);}},...overrides};
 const transport=new TransportCoordinator(config,s,{now:()=>now,fetchImpl:async(url,options)=>{
  assert.ok(s.confirmed>0,'A durable reservation must precede upstream fetch');
  const u=new URL(url);requests.push({path:u.pathname,headers:options.headers});
  if(u.pathname.includes('GetDepartureBoard'))return Response.json({trainServices:[item('a','11'),item('b','12')],generatedAt:new Date(now).toISOString()});
  if(u.pathname.includes('GetServiceDetails'))return Response.json({subsequentCallingPoints:[{callingPoint:[{locationName:'Waterloo'}]}]});
  if(u.pathname.includes('/Arrivals'))return Response.json([]);
  if(u.pathname.includes('/Status'))return Response.json([]);
  if(u.pathname.includes('/StopPoint/Mode/tube'))return Response.json([{naptanId:'940GZZLUBST',modes:['tube'],commonName:'Baker Street Underground Station',zone:'1',lines:[{id:'bakerloo'}]}]);
  throw Error('Unexpected mocked route');
 },waitUntil:p=>jobs.push(p),logger});
 return {transport,requests,emails,config,advance(ms){now+=ms;},now:()=>now,async flush(){await Promise.all(jobs.splice(0));}};
}
const total=(s,g,w)=>capacityStatus(s.read(g),budgetsFor(g,env),begin).find(x=>x.window===w).used;

test('provisional ceilings are configurable downward, never silently above the default, with separate provider budgets',()=>{
 assert.deepEqual(budgetsFor('rail',{}).map(x=>[x.name,x.limit]),[['minute',100],['hour',4000],['utc_day',50000],['rolling_28_days',4000000]]);
 assert.deepEqual(budgetsFor('tfl',env).map(x=>x.limit),[400,25000]);
 assert.equal(budgetsFor('tfl',{})[0].limit,40);
 assert.equal(budgetsFor('rail',{LA_DD_RAIL_PER_HOUR:'3'})[1].limit,3);
 for(const value of ['0','4001','bad','1.5'])assert.throws(()=>budgetsFor('rail',{LA_DD_RAIL_PER_HOUR:value}));
});

test('rolling limits cannot be reset by crossing a clock boundary; overlapping buckets are conservatively counted',()=>{
 const s=freshState(),spec=[{name:'hour',span:3600000,bucket:60000,limit:2}];
 const end=begin+3599999;
 assert.ok(reserveRequest(s,spec,end).ok);
 assert.ok(reserveRequest(s,spec,end).ok);
 assert.equal(reserveRequest(s,spec,end+1).ok,false);
 assert.equal(reserveRequest(s,spec,end+3599999).ok,false);
 assert.ok(reserveRequest(s,spec,end+3600001).ok);
 const day=[{name:'utc_day',span:86400000,bucket:86400000,fixed:true,limit:1}];
 const d=freshState(),mid=Date.parse('2026-12-21T00:00:00Z');
 assert.ok(reserveRequest(d,day,mid-1).ok);assert.equal(reserveRequest(d,day,mid-1).ok,false);assert.ok(reserveRequest(d,day,mid).ok);
 const period=[{name:'period',span:28*86400000,bucket:86400000,limit:1}];
 const p=freshState();assert.ok(reserveRequest(p,period,mid-1).ok);assert.equal(reserveRequest(p,period,mid+27*86400000).ok,false);assert.ok(reserveRequest(p,period,mid+28*86400000).ok);
});

test('50 simultaneous misses across clients coalesce, cache survives repeated requests and expires without extending TTL',async()=>{
 const s=store(),m=mockTransport(s);
 const results=await Promise.all(Array.from({length:50},()=>m.transport.snapshot('rail-board','CLJ')));
 assert.ok(results.every(x=>x.ok&&x.expiresAt===begin+25000));assert.equal(m.requests.length,1);assert.equal(total(s,'rail','hour'),1);
 m.advance(24000);assert.equal((await m.transport.snapshot('rail-board','CLJ')).expiresAt,begin+25000);assert.equal(m.requests.length,1);
 m.advance(1000);assert.equal((await m.transport.snapshot('rail-board','CLJ')).expiresAt,begin+50000);assert.equal(m.requests.length,2);
});

test('rail board and service detail consume the same aggregate budget, cached data remains accessible, restart cannot reset counters',async()=>{
 const s=store(),m=mockTransport(s,{LA_DD_RAIL_PER_HOUR:'2'});
 assert.ok((await m.transport.snapshot('rail-board','CLJ')).ok);
 assert.ok((await m.transport.snapshot('rail-detail','a')).ok);
 assert.equal((await m.transport.snapshot('rail-detail','b')).code,'source_rate_limited');
 assert.equal((await m.transport.snapshot('rail-board','WAT')).code,'source_rate_limited');
 assert.ok((await m.transport.snapshot('rail-board','CLJ')).ok);
 assert.ok((await m.transport.snapshot('tube-status','all')).ok);
 assert.equal(m.requests.length,3);
 const restarted=mockTransport(s,{LA_DD_RAIL_PER_HOUR:'2'});
 assert.equal((await restarted.transport.snapshot('rail-board','CLJ')).code,'source_rate_limited');
 assert.equal(restarted.requests.length,0);
 await m.flush();
});

test('concurrent distinct misses cannot overrun quota even with overlapping network work',async()=>{
 const s=store(),m=mockTransport(s,{LA_DD_RAIL_PER_HOUR:'5'});
 const results=await Promise.all(Array.from({length:20},(_,i)=>m.transport.snapshot('rail-detail','svc-'+i)));
 assert.equal(results.filter(x=>x.ok).length,5);
 assert.equal(m.requests.length,5);assert.equal(total(s,'rail','hour'),5);
 await m.flush();
});

test('upstream failure and 429 count once, global cooldown survives restart, rejects invalid paths before reservation',async()=>{
 const s=store();let requests=0,now=begin;
 const config={...env};
 const make=()=>new TransportCoordinator(config,s,{now:()=>now,logger,fetchImpl:async()=>{requests++;return new Response(null,{status:429,headers:{'Retry-After':'60'}});}});
 const m=make();
 assert.equal((await m.snapshot('rail-board','CLJ')).code,'source_rate_limited');
 assert.equal(total(s,'rail','hour'),1);
 assert.equal((await make().snapshot('rail-detail','b')).code,'source_rate_limited');
 assert.equal(requests,1);
 assert.equal((await m.snapshot('rail-board','https://invalid.test')).ok,false);
 assert.equal((await m.snapshot('unknown','CLJ')).ok,false);
 now+=60001;assert.equal((await m.snapshot('rail-board','WAT')).code,'source_rate_limited');assert.equal(requests,2);
 assert.throws(()=>transportRequest({...env,LA_RDM_BOARD_URL:'https://invalid.test/GetDepartureBoard/{crs}'},'rail-board','CLJ'));
});

test('alerts cross 50, 75 and 90 once, reset only after falling below hysteresis, and survive delivery failure',async()=>{
 const s=store(),spec=[{name:'hour',span:3600000,bucket:60000,limit:10}];
 const messages=[];let fail=true,now=begin;
 const config={...env,CONTACT_EMAIL:{async send(message){messages.push(message);if(fail)throw Error('mock');}}};
 for(let i=0;i<10;i++)s.update('rail',state=>reserveRequest(state,spec,now));
 assert.deepEqual(s.read('rail').pending.map(x=>x.threshold),[50,75,90]);
 const m=new TransportCoordinator(config,s,{now:()=>now,logger,fetchImpl:async()=>{throw Error('No network');}});
 await m.flushAlerts('rail');assert.equal(messages.length,1);assert.equal(s.read('rail').pending.length,3);
 assert.match(messages[0].text,/50%.*hour/);assert.match(messages[0].text,/75%.*hour/);assert.match(messages[0].text,/90%.*hour/);assert.doesNotMatch(messages[0].text,/mock-board|mock-detail|mock-tfl/);
 await m.flushAlerts('rail');assert.equal(messages.length,1,'backoff avoids email storm');
 fail=false;now+=120001;await m.flushAlerts('rail');assert.equal(messages.length,2);assert.equal(s.read('rail').pending.length,0);
 await m.flushAlerts('rail');assert.equal(messages.length,2);
 now+=3600000;
 for(let i=0;i<5;i++)s.update('rail',state=>reserveRequest(state,spec,now));
 assert.deepEqual(s.read('rail').pending.map(x=>x.threshold),[50]);
});

test('a failed persistent reservation never permits the upstream fetch',async()=>{
 const s=store();s.sync=async()=>{throw Error('disk failure');};let calls=0;
 const m=new TransportCoordinator(env,s,{now:()=>begin,logger,fetchImpl:async()=>{calls++;return Response.json({});}});
 assert.equal((await m.snapshot('rail-board','CLJ')).ok,false);assert.equal(calls,0);
});

function cacheStub(){
 const entries=new Map();const ages=[];
 return {ages,async match(req){const r=entries.get(req.url);return r?.clone();},async put(req,res){entries.set(req.url,res.clone());ages.push(res.headers.get('Cache-Control'));}};
}
test('independent edge providers share station and service snapshots across platforms and limits, preserving calling points',async()=>{
 const s=store(),m=mockTransport(s),identities=[];
 const shared={...env,LA_DD_TRANSPORT:{getByName(name){identities.push(name);return m.transport;}}};
 const clients=[0,1,2].map(()=>createProviders(shared,{requireShared:true,cache:cacheStub(),now:m.now,fetchImpl:async()=>{throw Error('No direct upstream');}}));
 const results=await Promise.all([clients[0].rail({station:'CLJ',mode:'platform',platform:'11'}),clients[1].rail({station:'CLJ',mode:'concourse'}),clients[2].rail({station:'CLJ',mode:'platform',platform:'12'})]);
 assert.deepEqual(results.map(r=>r.rows.length),[1,2,1]);
 assert.equal(results[0].rows[0].callingGroups[0][0].name,'Waterloo');
 assert.equal(m.requests.filter(r=>r.path.includes('GetDepartureBoard')).length,1);assert.equal(m.requests.filter(r=>r.path.includes('GetServiceDetails')).length,2);
 assert.ok(identities.every(x=>x==='departure-desk-rail-v1'));
 await clients[0].tubeStations();await clients[1].status();
 assert.ok(identities.includes('departure-desk-tfl-v1'));
});

test('a late-arriving edge cache inherits the shared absolute expiry, not a new lifetime',async()=>{
 const s=store(),m=mockTransport(s);
 await m.transport.snapshot('rail-board','CLJ');
 m.advance(20000);
 const l1=cacheStub(),p=createProviders({...env,LA_DD_TRANSPORT:{getByName:()=>m.transport}},{requireShared:true,cache:l1,now:m.now});
 await p.railPlatforms('CLJ');assert.equal(l1.ages[0],'public, max-age=5');assert.equal(m.requests.length,1);
 m.advance(5001);await p.railPlatforms('CLJ');assert.equal(m.requests.length,2);
});

test('missing coordinator fails closed and unauthenticated arbitrary selections never call it',async()=>{
 let direct=0,stubCalls=0;
 const p=createProviders(env,{requireShared:true,cache:null,fetchImpl:async()=>{direct++;return Response.json([]);}});
 const protectedBoard=await handleDepartureDesk(new Request(base+'board?mode=concourse&station=WAT'),env,{authenticate:auth,providers:p});
 assert.equal((await protectedBoard.json()).unavailable,'source_unavailable');assert.equal(direct,0);
 const actual=await siteWorker.fetch(new Request(base+'teasers'),{});assert.equal(actual.status,200);assert.ok(Object.values((await actual.json()).boards).every(b=>b.unavailable==='source_unavailable'));
 const shared={...env,LA_DD_TRANSPORT:{getByName(){stubCalls++;throw Error('no access');}}};
 const denied=await handleDepartureDesk(new Request(base+'board?mode=concourse&station=WAT'),shared,{authenticate:anonymous,requireShared:true});
 assert.equal(denied.status,401);assert.equal(stubCalls,0);
});

test('bounded shared cache evicts expired and least recently used data without inflating usage accounting',()=>{
 const cache=new SnapshotCache({maxEntries:2,maxBytes:1000});
 cache.put('one',{x:1},begin+1000,begin);
 cache.put('two',{x:2},begin+2000,begin);
 assert.ok(cache.get('one',begin));
 cache.put('three',{x:3},begin+3000,begin);
 assert.equal(cache.get('two',begin),null);
 assert.equal(cache.get('one',begin+1000),null);
 assert.ok(cache.get('three',begin+2000));
});

import { tubeLines } from '../../departure-desk/catalogue.mjs';
import { tramStops } from '../../departure-desk/tram-stops.mjs';
import { tubeStations } from '../../departure-desk/tube-stations.mjs';
import { coordinator, DD_BINDING, snapshotSpec } from './capacity.mjs';
const TFL='https://api.tfl.gov.uk';
const DARWIN='https://realtime.nationalrail.co.uk/LDBWS/api/20220120';
// Public endpoints taken from the owner's actual RDM subscriptions (19 Dec 2026).
// These URLs are not secrets. Each API key must be supplied as a server-only binding.
export const RDM_ENDPOINTS=Object.freeze({
 board:'https://api1.raildata.org.uk/1010-live-departure-board-dep1_2/LDBWS/api/20220120/GetDepartureBoard/{crs}',
 details:'https://api1.raildata.org.uk/1010-service-details1_2/LDBWS/api/20220120/GetServiceDetails/{serviceid}',
 stations:'https://api1.raildata.org.uk/1010-nationalrail-knowledgebase-stations-feed-_json_---production5_0/stations'
});
// RDM products are versioned separately. Configure the exact subscription endpoints with
// no credentials in the URL. Restrict key-bearing requests to the RDM API gateway.
export function marketplaceUrl(raw,kind,value){
 if(!['board','details','stations'].includes(kind))throw new FeedError('rail_not_configured');
 const names=kind==='board'?['GetDepartureBoard','GetDepBoardWithDetails']:['GetServiceDetails'];
 const template=String(raw??'').trim();
 const urlPattern=kind==='stations'?/\/stations\/?$/i:new RegExp(`/(?:${names.join('|')})(?:/\\{(?:crs|serviceID|serviceId)\\})?/?$`,'i');
 let u,pathname;try{u=new URL(template);pathname=decodeURIComponent(u.pathname);}catch{throw new FeedError('rail_not_configured');}
 if(u.protocol!=='https:'||!/^api[0-9]+\.raildata\.org\.uk$/i.test(u.hostname)||u.port||u.username||u.password||u.search||u.hash||!urlPattern.test(pathname))throw new FeedError('rail_not_configured');
 if(kind==='stations')return u;
 u.pathname=pathname.replace(/\/\{(?:crs|serviceID|serviceId)\}\/?$/i,'').replace(/\/$/,'')+'/'+encodeURIComponent(value);return u;
}
const clean=(value,max=180)=>String(value??'').replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,max);
const array=value=>Array.isArray(value)?value:[];
const current=()=>new Date().toISOString();
export class FeedError extends Error { constructor(code,retryAfter=0){super(code);this.code=code;this.retryAfter=retryAfter;} }
function retrySeconds(value){const numeric=Number(value);const seconds=value&&Number.isFinite(numeric)?numeric:value?(Date.parse(value)-Date.now())/1000:120;return Math.min(900,Math.max(60,Math.ceil(Number.isFinite(seconds)?seconds:120)));}
function normaliseArrivals(rows,now,suffix){
 const arrivals=rows.map(r=>({destination:clean(r.destinationName||r.towards).replace(suffix,''), expectedAt:Number.isFinite(Date.parse(r.expectedArrival))?Date.parse(r.expectedArrival):Number.isFinite(r.timeToStation)?now+Math.max(0,r.timeToStation)*1000:NaN,
    expiresAt:Date.parse(r.timeToLive)||null,platform:clean(r.platformName),id:clean(r.id||r.vehicleId)}))
  .filter(r=>r.destination&&Number.isFinite(r.expectedAt)&&r.expectedAt>=now-15000&&(!r.expiresAt||r.expiresAt>now))
  .sort((a,b)=>a.expectedAt-b.expectedAt);
 const seen=new Set();return arrivals.filter(r=>{const key=r.id||`${r.destination}:${r.expectedAt}`;if(seen.has(key))return false;seen.add(key);return true;}).slice(0,3);
}
export function normaliseTube(rows,selection,now=Date.now()){
 const matches=array(rows).filter(r=>r.lineId===selection.line && (selection.direction==='northbound'?/northbound/i.test(r.platformName??''):r.direction===selection.direction));
 return normaliseArrivals(matches,now,/ Underground Station$/i);
}
const tramNames=new Map(tramStops.map(({id,name})=>[id,name]));
const londonTime=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function tramTimetableRows(payloads,now){
 const [hour,minute]=londonTime.format(now).split(':').map(Number);
 const currentMinute=hour*60+minute;
 const rows=new Map();
 for(const payload of payloads){
  for(const route of array(payload?.timetable?.routes)){
   const destinations=new Map(array(route.stationIntervals).map(interval=>[String(interval.id),tramNames.get(interval.intervals?.at(-1)?.stopId)]));
   for(const schedule of array(route.schedules).filter(schedule=>schedule.name==='Daily')){
    for(const journey of array(schedule.knownJourneys)){
     const destination=destinations.get(String(journey.intervalId));
     if(!destination||!/^\d{1,2}$/.test(journey.hour)||!/^\d{1,2}$/.test(journey.minute)||Number(journey.hour)>47||Number(journey.minute)>59)continue;
     // TfL uses hours beyond 23 for journeys after midnight.
     const scheduled=String(Number(journey.hour)%24).padStart(2,'0')+':'+String(journey.minute).padStart(2,'0');
     const minutesAway=((Number(journey.hour)*60+Number(journey.minute))-currentMinute+1440)%1440;
     if(minutesAway>120)continue;
     const id=scheduled+':'+destination;
     rows.set(id,{id,destination,scheduled,minutesAway});
    }
   }
  }
 }
 return [...rows.values()].sort((a,b)=>a.minutesAway-b.minutesAway).slice(0,3).map(({minutesAway,...row})=>row);
}
export function normaliseRailService(item,detail){
 const destination=array(item.destination).map(d=>clean(d.locationName)).filter(Boolean).join(' / ');
 const calls=array(detail?.subsequentCallingPoints??item.subsequentCallingPoints).map(group=>array(group.callingPoint??group).map(c=>({name:clean(c.locationName),cancelled:c.isCancelled===true,scheduled:clean(c.st,12),expected:clean(c.et,20)})).filter(c=>c.name));
 return {id:clean(item.serviceID,300),destination,scheduled:clean(item.std,12),expected:clean(item.etd,30),platform:clean(item.platform,10),operator:clean(item.operator),
  cancelled:item.isCancelled===true,reason:clean(item.cancelReason||item.delayReason,350),length:Number.isInteger(item.length)&&item.length>0?item.length:null,callingGroups:calls,detailsAvailable:!!detail||Array.isArray(item.subsequentCallingPoints)};
}
export function filterRail(rows,selection){const list=array(rows).filter(r=>r.destination&&r.scheduled);return selection.mode==='platform'?list.filter(r=>r.platform&&r.platform.toUpperCase()===selection.platform.toUpperCase()).slice(0,3):list.slice(0,5);}
export async function fetchTransportJson(url,headers={},fetchImpl=fetch,allowMissing=false){
  // The isolated Worker live probe succeeded with AbortController/manual redirect.
  // Never follow redirects with credentials; any 3xx is rejected as a non-OK response.
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),10000);
  try{
   let response;try{response=await fetchImpl(url,{headers:{Accept:'application/json',...headers},signal:controller.signal,redirect:'manual'});}catch{throw new FeedError('source_unavailable');}
   if(allowMissing&&response.status===404)return null;
   if(response.status===429)throw new FeedError('source_rate_limited',retrySeconds(response.headers.get('Retry-After')));
   if(!response.ok)throw new FeedError(response.status===401||response.status===403?'source_not_authorised':'source_unavailable');
   try{return await response.json();}catch{throw new FeedError('source_unavailable');}
  }finally{clearTimeout(timer);}
 }

// Construct only the known provider requests. Never accept arbitrary URLs or
// credential-bearing headers over the Durable Object RPC interface.
export function transportRequest(env,kind,id){
 const spec=snapshotSpec(kind,id);
 if(!spec)throw new FeedError('source_unavailable');
 if(spec.group==='tfl'){
  const [station,direction]=id.split(':');
  const paths={
   'tube-arrivals':'/StopPoint/'+encodeURIComponent(id)+'/Arrivals',
   'tube-status':'/Line/Mode/tube/Status',
   'tram-arrivals':'/Line/tram/Arrivals',
   'tram-timetable':'/Line/tram/Timetable/'+encodeURIComponent(station)
  };
  const url=new URL(TFL+paths[kind]);
  if(kind==='tram-timetable')url.searchParams.set('direction',direction);
  if(env.LA_TFL_APP_KEY)url.searchParams.set('app_key',env.LA_TFL_APP_KEY);
  return {url:url.toString(),headers:{},allowMissing:kind==='tram-timetable'};
 }
 const useRdm=!!(env.LA_RDM_BOARD_URL||env.LA_RDM_BOARD_KEY||env.LA_RDM_DETAILS_URL||env.LA_RDM_DETAILS_KEY);
 const board=kind==='rail-board';
 const query={numRows:'120',timeOffset:'0',timeWindow:'120'};
 if(!useRdm){
  if(!env.LA_DARWIN_USERNAME||!env.LA_DARWIN_PASSWORD)throw new FeedError('rail_not_configured');
  const url=DARWIN+(board?'/GetDepartureBoard/':'/GetServiceDetails/')+encodeURIComponent(id)+(board?'?'+new URLSearchParams(query):'');
  return {url,headers:{Authorization:'Basic '+btoa(env.LA_DARWIN_USERNAME+':'+env.LA_DARWIN_PASSWORD)}};
 }
 const key=board?env.LA_RDM_BOARD_KEY:env.LA_RDM_DETAILS_KEY;
 if(!key)throw new FeedError('rail_not_configured');
 const url=marketplaceUrl(board?(env.LA_RDM_BOARD_URL||RDM_ENDPOINTS.board):(env.LA_RDM_DETAILS_URL||RDM_ENDPOINTS.details),board?'board':'details',id);
 if(board)url.search=new URLSearchParams(query).toString();
 return {url:url.toString(),headers:{'x-apikey':key}};
}

// Cache only upstream public transport data, never authenticated responses or cookies.
export function createProviders(env,{fetchImpl=fetch,cache=globalThis.caches?.default,now=Date.now,cacheOrigin='https://www.londonadvanced.com',requireShared=false}={}){
 const inFlight=new Map();
 const shared=requireShared||!!env[DD_BINDING];
 async function cached(key,ttl,load){
  const req=new Request(`${cacheOrigin}/__departure-desk-cache/${encodeURIComponent(key)}`);
  if(cache){try{const hit=await cache.match(req);if(hit)return await hit.json();}catch{}}
  if(inFlight.has(key))return inFlight.get(key);
  const pending=(async()=>{const value=await load();if(cache){try{await cache.put(req,new Response(JSON.stringify(value),{headers:{'Content-Type':'application/json','Cache-Control':`public, max-age=${ttl}`}}));}catch{}}return value;})();
  inFlight.set(key,pending);try{return await pending;}finally{inFlight.delete(key);}
 }
 // The edge is only an L1 cache. Its expiry is the coordinator's absolute
 // expiry, so visiting a new data centre cannot extend a snapshot's lifetime.
 async function snapshot(kind,id,legacyKey,legacyLoad){
  const spec=snapshotSpec(kind,id);
  if(!spec)throw new FeedError('source_unavailable');
  if(!shared)return cached(legacyKey,spec.ttl,legacyLoad);
  const req=new Request(cacheOrigin+'/__departure-desk-cache/global-v1/'+encodeURIComponent(kind+':'+id));
  if(cache){try{const hit=await cache.match(req);if(hit){const data=await hit.json();if(data.ok&&data.expiresAt>now())return data.value;}}catch{}}
  let result;
  try{result=await coordinator(env,spec.group).snapshot(kind,id);}
  catch{throw new FeedError('source_unavailable');} // Fail closed; never bypass the quota coordinator.
  if(!result?.ok)throw new FeedError(result?.code||'source_unavailable',result?.retryAfter||0);
  const seconds=Math.floor((result.expiresAt-now())/1000);
  if(result.expiresAt<=now())throw new FeedError('source_unavailable');
  if(seconds>0&&cache){try{await cache.put(req,new Response(JSON.stringify(result),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age='+seconds}}));}catch{}}
  return result.value;
 }
 const json=(url,headers={})=>fetchTransportJson(url,headers,fetchImpl);
 // Shared per-colo cooldown across every TfL endpoint, scoped to anonymous vs
 // configured key. Do not retry a 429 repeatedly from independently refreshing boards.
 const tflCooldown=new Request(cacheOrigin+'/__departure-desk-cache/tfl-backoff-v1-'+(env.LA_TFL_APP_KEY?'keyed':'anonymous'));
 let tflRetryAt=0;
 const tfl=async (kind,id)=>{
  let blockedUntil=tflRetryAt;
  if(cache){try{const hit=await cache.match(tflCooldown);if(hit)blockedUntil=Math.max(blockedUntil,Number(await hit.text())||0);}catch{}}
  if(blockedUntil>now())throw new FeedError('source_rate_limited',Math.ceil((blockedUntil-now())/1000));
  const request=transportRequest(env,kind,id);
  try{return await fetchTransportJson(request.url,request.headers,fetchImpl,request.allowMissing);}catch(err){
   if(err instanceof FeedError&&err.code==='source_rate_limited'){
    tflRetryAt=now()+err.retryAfter*1000;
    if(cache){try{await cache.put(tflCooldown,new Response(String(tflRetryAt),{headers:{'Cache-Control':'public, max-age='+err.retryAfter}}));}catch{}}
   }
   throw err;
  }
 };
 const useRdm=!!(env.LA_RDM_BOARD_URL||env.LA_RDM_BOARD_KEY||env.LA_RDM_DETAILS_URL||env.LA_RDM_DETAILS_KEY);
 const railBoard=async station=>{const r=transportRequest(env,'rail-board',station);return json(r.url,r.headers);};
 const stationBoard=async station=>{const payload=await snapshot('rail-board',station,`darwin-board:${useRdm?'rdm':'legacy'}:${station}`,()=>railBoard(station));if(!payload||typeof payload!=='object'||(!Array.isArray(payload.trainServices)&&payload.trainServices!=null)||(!Array.isArray(payload.trainServices)&&!payload.crs&&!payload.locationName)||payload.areServicesAvailable===false)throw new FeedError('source_unavailable');return payload;};
 const announcedPlatforms=all=>[...new Set(all.map(x=>x.platform).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'en-GB',{numeric:true}));
 const railDetail=async id=>{const r=transportRequest(env,'rail-detail',id);return json(r.url,r.headers);};
 return {
  async tubeStations(){return tubeStations;},
  async tube(selection){const data=await snapshot('tube-arrivals',selection.station,`tfl-arrivals:${selection.station}`,()=>tfl('tube-arrivals',selection.station));
   if(!Array.isArray(data))throw new FeedError('source_unavailable');const directions={};for(const r of data){if(r.lineId===selection.line&&['inbound','outbound'].includes(r.direction)&&r.platformName)directions[r.direction]=clean(r.platformName);}return {mode:'tube',selection,rows:normaliseTube(data,selection,now()),directions,updatedAt:current(),source:'TfL'};},
  async tram(selection){
   const result={mode:'tram',selection,source:'TfL'};
   let liveError;
   try{
    const live=await snapshot('tram-arrivals','all','tfl-tram-arrivals',()=>tfl('tram-arrivals','all'));
    if(!Array.isArray(live))throw new FeedError('source_unavailable');
    const predictions=live.filter(row=>row.lineId==='tram'&&String(row.naptanId).replace(/^9400ZZ(CR[A-Z]{3})\d+$/,'940GZZ$1')===selection.station);
    const rows=normaliseArrivals(predictions,now(),/ Tram Stop$/i);
    if(rows.length)return {...result,rows,updatedAt:current()};
   }catch(error){liveError=error;}
   const timetables=await Promise.allSettled(['inbound','outbound'].map(direction=>{
    const id=selection.station+':'+direction;
    return snapshot('tram-timetable',id,'tfl-tram-timetable:'+id,()=>tfl('tram-timetable',id));
   }));
   const payloads=timetables.flatMap(response=>response.status==='fulfilled'&&Array.isArray(response.value?.timetable?.routes)?[response.value]:[]);
   if(!payloads.length)throw liveError??new FeedError('source_unavailable');
   return {...result,rows:tramTimetableRows(payloads,now()),scheduled:true,updatedAt:current()};
  },
  async status(){const data=await snapshot('tube-status','all','tfl-line-status',()=>tfl('tube-status','all'));
   if(!Array.isArray(data))throw new FeedError('source_unavailable');return {mode:'status',rows:data.filter(x=>tubeLines.includes(x.id)).map(x=>({line:clean(x.name),status:array(x.lineStatuses).map(y=>clean(y.statusSeverityDescription)).filter(Boolean).join(' / '),reason:array(x.lineStatuses).map(y=>clean(y.reason,500)).filter(Boolean).join(' ')})),updatedAt:current(),source:'TfL'};},
  async railPlatforms(station){const payload=await stationBoard(station);const all=array(payload.trainServices).map(item=>normaliseRailService(item));return {platforms:announcedPlatforms(all),updatedAt:payload.generatedAt||current(),source:'National Rail / Darwin'};},
  async rail(selection){const payload=await stationBoard(selection.station);
   const services=array(payload.trainServices);const all=services.map(item=>normaliseRailService(item));
   const selected=filterRail(all,selection);const rows=await Promise.all(selected.map(async x=>{
    const item=services.find(s=>s.serviceID===x.id);if(!item?.serviceID||!x.id||x.detailsAvailable)return x;
    try{const detail=await snapshot('rail-detail',item.serviceID,`darwin-details:${useRdm?'rdm':'legacy'}:${encodeURIComponent(item.serviceID)}`,()=>railDetail(item.serviceID));return normaliseRailService(item,detail);}catch{return x;}
   }));
   return {mode:selection.mode,selection,rows,platforms:announcedPlatforms(all),platformAvailable:payload.platformAvailable!==false,unassignedCount:all.filter(x=>!x.platform).length,updatedAt:payload.generatedAt||current(),source:'National Rail / Darwin'};
  }
 };
}

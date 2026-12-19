// One-shot read-only RDM smoke test. Run with server-only environment variables.
// Never log the keys, raw response bodies, headers, request URLs or transient service IDs.
import {pathToFileURL} from 'node:url';
import {RDM_ENDPOINTS,marketplaceUrl} from '../worker/departure-desk/providers.mjs';
import {platformStations} from '../departure-desk/catalogue.mjs';

const isRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const codeOf=record=>String(record?.crsCode??record?.crs??record?.CrsCode??record?.CRS??'').trim().toUpperCase();
const validCode=code=>/^[A-Z]{3}$/.test(code);

// The full JSON feed is large and changes overnight. Do not fetch it on app page loads.
// Keep schema detection conservative: an unexpected response is a diagnostic failure,
// never a reason to clear the London catalogue or infer stations from arbitrary fields.
export function summariseStationReference(payload,candidateIds=platformStations.map(x=>x.id)){
 const rows=[payload,payload?.stations,payload?.stationList,payload?.StationList,payload?.stationList?.station,payload?.StationList?.Station].find(Array.isArray);
 if(!rows)return {ok:false,reason:'unrecognised_station_schema'};
 const codes=new Set(rows.filter(isRecord).map(codeOf).filter(validCode));
 if(codes.size<1000)return {ok:false,reason:'unexpectedly_small_or_unrecognised_station_feed',recordCount:rows.length,recognisedCodes:codes.size};
 const missing=[...new Set(candidateIds)].filter(id=>!codes.has(id)).sort();
 return {ok:true,recordCount:rows.length,recognisedCodes:codes.size,matchedLondonCodes:new Set(candidateIds).size-missing.length,missingLondonCodes:missing};
}

export async function probeRdm(env,{fetchImpl=fetch,station='CLJ'}={}){
 if(!validCode(station))throw Error('Use an uppercase three-letter CRS code.');
 const report={station};
 async function request(kind,key,url,value,params){
  if(!key)return {result:{ok:false,reason:'key_not_configured'}};
  let target;try{target=marketplaceUrl(url,kind,value);if(params)target.search=new URLSearchParams(params).toString();}catch{return {result:{ok:false,reason:'invalid_endpoint'}};}
  try{
   const response=await fetchImpl(target.toString(),{headers:{Accept:'application/json','x-apikey':key},redirect:'error',signal:AbortSignal.timeout(kind==='stations'?60000:15000)});
   if(!response.ok)return {result:{ok:false,reason:'http_error',httpStatus:response.status}};
   try{return {data:await response.json(),result:{ok:true,httpStatus:response.status}};}catch{return {result:{ok:false,reason:'invalid_json',httpStatus:response.status}};}
  }catch{return {result:{ok:false,reason:'network_error'}};}
 }
 const board=await request('board',env.LA_RDM_BOARD_KEY,env.LA_RDM_BOARD_URL||RDM_ENDPOINTS.board,station,{numRows:'120',timeOffset:'0',timeWindow:'120'});
 const trains=board.data?.trainServices;
 report.departures=board.result.ok?(isRecord(board.data)&&Array.isArray(trains)&&(!board.data.crs||board.data.crs===station)&&board.data.areServicesAvailable!==false?{...board.result,services:trains.length,servicesWithPlatforms:trains.filter(x=>Boolean(x?.platform)).length}:{ok:false,reason:'unexpected_or_unavailable_board_payload'}):board.result;
 const service=report.departures.ok&&trains.find(x=>typeof x?.serviceID==='string'&&x.serviceID.length&&x.isCancelled!==true);
 if(!service)report.details={ok:false,reason:env.LA_RDM_DETAILS_KEY?'no_usable_live_service_id':'key_not_configured'};
 else{
  const detail=await request('details',env.LA_RDM_DETAILS_KEY,env.LA_RDM_DETAILS_URL||RDM_ENDPOINTS.details,service.serviceID);
  const groups=detail.data?.subsequentCallingPoints;
  const callingPoints=Array.isArray(groups)?groups.flatMap(g=>Array.isArray(g?.callingPoint)?g.callingPoint:Array.isArray(g)?g:[]):[];
  report.details=detail.result.ok?(callingPoints.some(p=>typeof p?.locationName==='string'&&p.locationName.trim())?{...detail.result,callingPoints:callingPoints.length}:{ok:false,reason:'calling_points_not_confirmed'}):detail.result;
 }
 const stations=await request('stations',env.LA_RDM_STATIONS_KEY,env.LA_RDM_STATIONS_URL||RDM_ENDPOINTS.stations);
 report.knowledgebase=stations.result.ok?summariseStationReference(stations.data):stations.result;
 report.ok=[report.departures,report.details,report.knowledgebase].every(x=>x.ok);
 return report;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{const result=await probeRdm(process.env,{station:process.argv[2]||'CLJ'});console.log(JSON.stringify(result,null,2));if(!result.ok)process.exitCode=1;}
 catch{console.error('RDM verification could not complete. Check station code and server-side configuration.');process.exitCode=1;}
}

import { tramStops } from '../../departure-desk/tram-stops.mjs';
import { terminalStations, platformStations, platformReference, fixedBoards, platformPattern } from '../../departure-desk/catalogue.mjs';
import { createProviders, FeedError } from './providers.mjs';
const prefix='/api/account/departure-desk/';
const tramMap=new Map(tramStops.map(s=>[s.id,s.name]));
const terminalMap=new Map(terminalStations.map(s=>[s.id,s.name]));
const platformMap=new Map(platformStations.map(s=>[s.id,s.name]));
// Unverified BPLAN planning IDs may include non-passenger locations. Never expose them in production.
const publicPlatformStations=platformStations.map(({referencePlatforms,...station})=>station);
const allowedKeys={tube:['mode','station','line','direction'],tram:['mode','station'],platform:['mode','station','platform'],concourse:['mode','station'],status:['mode']};
function respond(body,status=200,cookie){const headers=new Headers({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});if(cookie)headers.set('Set-Cookie',cookie);return Response.json(body,{status,headers});}
const bad=(code,status,cookie)=>respond({error:code},status,cookie);
function unavailable(selection,error){return {mode:selection.mode,selection,rows:[],source:['tube','tram','status'].includes(selection.mode)?'TfL':'National Rail / Darwin',unavailable:error instanceof FeedError?error.code:'source_unavailable'};}
async function board(providers,selection){try{return selection.mode==='tube'?await providers.tube(selection):selection.mode==='tram'?await providers.tram(selection):selection.mode==='status'?await providers.status():await providers.rail(selection);}catch(err){return unavailable(selection,err);}}
export async function handleDepartureDesk(request,env,{authenticate,requireShared=false,providers=createProviders(env,{requireShared}),includeReferencePlatforms=false}={}){
 const url=new URL(request.url);if(request.method!=='GET')return bad('method_not_allowed',405);
 const path=url.pathname.slice(prefix.length);
 // No query parameters, no arbitrary mode, station or platform. Public snapshots never share a member response.
 if(path==='teasers'){
  if(url.search)return bad('invalid_request',400);
  const entries=await Promise.all(Object.entries(fixedBoards).map(async ([key,s])=>{const result=await board(providers,s);const {platforms,directions,unassignedCount,...preview}=result;return [key,preview];}));
  return respond({boards:Object.fromEntries(entries)});
 }
 if(!['catalogue','board','platforms'].includes(path))return bad('not_found',404);
 if(typeof authenticate!=='function')return bad('account_service_unavailable',503);
 // Reuse the same verified London Advanced session and active account profile checks.
 let auth;try{auth=await authenticate(new Request(new URL('/api/account/session',url.origin),{headers:{Cookie:request.headers.get('Cookie')||''}}));}catch{return bad('account_service_unavailable',503);}
 const cookie=auth.headers.get('Set-Cookie');let session;try{session=await auth.json();}catch{return bad('account_service_unavailable',503,cookie);}
 if(!auth.ok)return bad(auth.status>=500?'account_service_unavailable':'sign_in_required',auth.status>=500?503:401,cookie);
 if(!session.member)return bad('sign_in_required',401,cookie);
 if(session.member.profile?.state!=='active')return bad('account_unavailable',403,cookie);
 if(path==='catalogue'){
  if(url.search)return bad('invalid_request',400,cookie);
  const stationCatalogue={tram:tramStops,rail:terminalStations,railPlatforms:includeReferencePlatforms?platformStations:publicPlatformStations,...(includeReferencePlatforms?{platformReference}:{})};
  try{return respond({tube:await providers.tubeStations(),...stationCatalogue},200,cookie);}catch(err){return respond({tube:[],...stationCatalogue,tubeUnavailable:true,tubeUnavailableReason:err instanceof FeedError?err.code:'catalogue_unavailable'},200,cookie);}
 }
 if(path==='platforms'){
  const station=url.searchParams.get('station');
  if([...url.searchParams.keys()].some(k=>k!=='station')||url.searchParams.getAll('station').length!==1||!platformMap.has(station))return bad('invalid_selection',400,cookie);
  try{return respond(await providers.railPlatforms(station),200,cookie);}catch(err){return respond({platforms:[],unavailable:err instanceof FeedError?err.code:'source_unavailable'},200,cookie);}
 }
 const mode=url.searchParams.get('mode');if(!Object.hasOwn(allowedKeys,mode)||[...url.searchParams.keys()].some(k=>!allowedKeys[mode].includes(k)||url.searchParams.getAll(k).length!==1))return bad('invalid_request',400,cookie);
 let selection={mode};const station=url.searchParams.get('station');
 if(mode==='tube'){
  let catalogue;try{catalogue=await providers.tubeStations();}catch{return bad('catalogue_unavailable',503,cookie);}
  const record=catalogue.find(x=>x.id===station),line=url.searchParams.get('line'),direction=url.searchParams.get('direction');
  if(!record||!record.lines.includes(line)||!['inbound','outbound','northbound'].includes(direction))return bad('invalid_selection',400,cookie);
  selection={mode,station,line,direction,name:record.name};
 }else if(mode==='tram'){
  if(!tramMap.has(station))return bad('invalid_selection',400,cookie);
  selection={mode,station,name:tramMap.get(station)};
 }else if(mode==='concourse'||mode==='platform'){
  const map=mode==='platform'?platformMap:terminalMap;if(!map.has(station))return bad('invalid_selection',400,cookie);
  selection={mode,station,name:map.get(station)};
  if(mode==='platform'){const platform=url.searchParams.get('platform');if(!platformPattern.test(platform??''))return bad('invalid_platform',400,cookie);selection.platform=platform.toUpperCase();}
 }
 return respond(await board(providers,selection),200,cookie);
}

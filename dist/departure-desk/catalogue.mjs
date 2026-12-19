import { additionalPlatformStations, platformReference } from "./platform-catalogue.mjs";
// National Rail's official London Terminals group, plus the requested Clapham Junction.
// https://www.nationalrail.co.uk/travel-information/travelling-in-london/
export const terminalStations = Object.freeze([
 ['BFR','London Blackfriars'], ['CST','London Cannon Street'], ['CHX','London Charing Cross'],
 ['CTK','City Thameslink'], ['CLJ','Clapham Junction'], ['EUS','London Euston'],
 ['FST','London Fenchurch Street'], ['KGX','London King’s Cross'], ['LST','London Liverpool Street'],
 ['LBG','London Bridge'], ['MYB','London Marylebone'], ['MOG','Moorgate'], ['OLD','Old Street'],
 ['PAD','London Paddington'], ['STP','London St Pancras International'], ['VXH','Vauxhall'],
 ['VIC','London Victoria'], ['WAT','London Waterloo'], ['WAE','London Waterloo East'],
].map(([id,name])=>({id,name})).sort((a,b)=>a.name.localeCompare(b.name,'en-GB')));
export const tubeLines = Object.freeze(['bakerloo','central','circle','district','hammersmith-city','jubilee','metropolitan','northern','piccadilly','victoria','waterloo-city']);
export const fixedBoards = Object.freeze({
 tube: {mode:'tube',station:'940GZZLUBST',line:'bakerloo',direction:'northbound',name:'Baker Street'},
 platform: {mode:'platform',station:'CLJ',platform:'11',name:'Clapham Junction'},
 concourse: {mode:'concourse',station:'WAT',name:'London Waterloo'},
});
export const platformPattern=/^(?:[0-9]{1,2}[A-Z]{0,2}|[A-Z]{1,2})$/i;
const property=(station,key)=>station.additionalProperties?.find(p=>String(p.key).toLowerCase()===key.toLowerCase())?.value;
export function tubeCatalogue(points){
 const result=new Map();
 for (const point of points){
  const id=point.naptanId||point.id;
  if(!/^940GZZLU[A-Z0-9]+$/.test(id??'')||!point.modes?.includes('tube')) continue;
  const zones=String(property(point,'zone')??point.zone??'').match(/\d+/g)?.map(Number)||[];
  if(!zones.some(n=>n>=1&&n<=4)) continue;
  const lines=(point.lines??[]).map(x=>x.id).filter(x=>tubeLines.includes(x));
  if(!lines.length) continue;
  const name=String(point.commonName||point.name||'').replace(/ Underground Station$/i,'').trim();
  if(!name)continue;
  const prev=result.get(id);result.set(id,{id,name,zones:[...new Set([...(prev?.zones||[]),...zones])],lines:[...new Set([...(prev?.lines||[]),...lines])].sort()});
 }
 return [...result.values()].sort((a,b)=>a.name.localeCompare(b.name,'en-GB'));
}

// Separate station scope for platform mode. Older BPLAN codes only provide provisional
// suggestions; they never become confirmed physical platforms automatically.
export { platformReference };
const terminalNames=new Map(terminalStations.map(s=>[s.id,s.name]));
const stationRefs=additionalPlatformStations.filter(s=>/^[A-Z]{3}$/.test(s.id)&&typeof s.name==='string'&&Array.isArray(s.platforms)&&s.platforms.every(p=>platformPattern.test(p))).map(s=>({...s,name:terminalNames.get(s.id)||s.name,referencePlatforms:(s.referencePlatforms||[]).filter(p=>platformPattern.test(p))}));
export const platformStations=Object.freeze([...new Map([...terminalStations,...stationRefs].map(s=>[s.id,s])).values()].sort((a,b)=>a.name.localeCompare(b.name,'en-GB')));

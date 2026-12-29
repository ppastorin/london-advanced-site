import { copy } from './copy.mjs';
import { fixedBoards, platformPattern } from './board-constants.mjs';
import { createDisplay, stationCalls, status, countdownValue } from './display.mjs';
const root=document.querySelector('#departure-desk');
if(root)init(root);
function init(root){
 const language=copy[root.dataset.locale]||copy.en;
 const t=root.dataset.preview==='true'?{...language,account:language.previewAccount,noAuth:language.previewNoAuth}:language;
 const byId=id=>root.querySelector(`#${id}`);
 const api='/api/account/departure-desk/';
 const preview=root.dataset.preview==='true';
 const publicView=byId('dd-public'),memberView=byId('dd-member'),access=byId('dd-access'),memberAccess=byId('dd-member-access'),logout=byId('dd-logout'),accountMessage=byId('dd-member-account-message');
 const station=byId('dd-station'),line=byId('dd-line'),direction=byId('dd-direction'),platform=byId('dd-platform');
 const message=byId('dd-live-message'),catalogueMessage=byId('dd-catalogue-message');
 let memberCheck=false,memberAbort=null,signingOut=false,authVersion=0,member=false,mode='tube',catalogue={tube:[],tram:[],rail:[]},active=null,interval=0,requestVersion=0,abort=null,platformAbort=null,latest=null;
 let previews=new Map(),modeSelections={tube:{station:fixedBoards.tube.station,line:fixedBoards.tube.line,direction:'inbound'},tram:{station:'940GZZCRECR'},platform:{station:fixedBoards.platform.station,platform:fixedBoards.platform.platform},concourse:{station:fixedBoards.concourse.station},status:{}};
 const initialCount=matchMedia('(max-width: 900px)').matches?3:5;
 let count=initialCount;
 const dateFormat=new Intl.DateTimeFormat(root.dataset.locale==='it'?'it-IT':'en-GB',{timeZone:'Europe/London',hour:'2-digit',minute:'2-digit',second:'2-digit'});
 async function get(url,signal){const response=await fetch(url,{credentials:'same-origin',cache:'no-store',signal});let body;try{body=await response.json();}catch{body={error:'source_unavailable'};}if(!response.ok){const err=new Error(body.error||'source_unavailable');err.status=response.status;throw err;}return body;}
 function selectOptions(el,values,wanted){el.replaceChildren();for(const v of values){const option=document.createElement('option');option.value=v.id;option.textContent=v.name;el.append(option);}if(values.some(x=>x.id===wanted))el.value=wanted;return el.value;}
 function sourceMessage(board){if(board.mode==='tram'&&board.scheduled)return board.rows?.length?t.tramScheduled:t.tramNoScheduled;if(board.mode==='tram'&&board.unavailable&&board.unavailable!=='source_rate_limited')return t.tramUnavailable;if(board.unavailable)return board.unavailable==='rail_not_configured'?t.railNotConfigured:board.source==='TfL'&&board.unavailable==='source_rate_limited'?t.rateLimited:t.unavailable;if(!board.rows?.length){return board.mode==='platform'?t.noPlatform:t.empty;}const time=Date.parse(board.updatedAt);if(!Number.isFinite(time))return t.waiting;return `${t.updated}: ${dateFormat.format(time)} · ${board.source}`;}
 function displayMessage(el,board){el.textContent=sourceMessage(board);el.classList.toggle('dd-outage',Boolean(board.unavailable));}
 function controlCount(){root.querySelectorAll('button[data-count]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.count)===count)));byId('dd-active-shell').dataset.count=String(count);}
 function cancel(){clearInterval(interval);interval=0;abort?.abort();abort=null;platformAbort?.abort();platformAbort=null;requestVersion++;}
 function destroyPreviews(){for(const v of previews.values())v.display.destroy();previews.clear();}
 function initPreviews(){for(const el of root.querySelectorAll('[data-teaser]')){const name=el.dataset.teaser;const previewCount=name==='concourse'?initialCount:5;if(name==='concourse')el.closest('.dd-shell').dataset.count=String(previewCount);previews.set(name,{display:createDisplay(el,{mode:name,count:previewCount}),message:root.querySelector(`[data-message="${name}"]`),latest:null});}}
 function showAccount(signedIn,reason){
  access.hidden=signedIn;memberAccess.hidden=!signedIn||preview;
  if(signedIn)accountMessage.textContent=reason||t.signedIn;
  else byId('dd-account-message').textContent=reason||t.account;
 }
 function setPublic(reason,signedIn=false){cancel();member=false;leaveScreen(false);active?.destroy();active=null;memberView.hidden=true;publicView.hidden=false;showAccount(signedIn,reason);byId('dd-details').replaceChildren();byId('dd-active-title').textContent='';destroyPreviews();initPreviews();refreshTeasers();interval=setInterval(refreshTeasers,30000);}
 async function refreshTeasers(){if(document.hidden||member||signingOut)return;if(abort)return;const ac=new AbortController();abort=ac;try{const data=await get(api+'teasers',ac.signal);if(member||ac.signal.aborted)return;for(const [mode,p] of previews){const next=data.boards?.[mode];if(next){if(next.unavailable&&p.latest&&!p.latest.unavailable){p.message.textContent=t.stale;p.message.classList.add('dd-outage');}else{p.latest=next;p.display.update(next);displayMessage(p.message,next);}}}}catch(e){if(!ac.signal.aborted&&!member)for(const p of previews.values()){p.message.textContent=p.latest?t.stale:t.unavailable;p.message.classList.add('dd-outage');if(!p.latest)p.display.update({mode:[...previews].find(([,v])=>v===p)?.[0],rows:[],unavailable:true});}}finally{if(abort===ac)abort=null;}}
 function syncLines(){const s=catalogue.tube.find(x=>x.id===station.value),saved=modeSelections.tube;const options=(s?.lines??[]).map(id=>({id,name:id.split('-').map(x=>x.charAt(0).toUpperCase()+x.slice(1)).join(' & ')}));selectOptions(line,options,saved.line);selectOptions(direction,[{id:'inbound',name:t.inbound},{id:'outbound',name:t.outbound}],saved.direction);}
 function fillPlatformChoices(stationId,live=[]){const dl=byId('dd-platforms');dl.replaceChildren();const record=catalogue.railPlatforms.find(x=>x.id===stationId);const historical=record?.referencePlatforms||[],physical=record?.platforms||[];const announced=new Set(live);const verified=new Set(physical);for(const p of [...new Set([...live,...physical,...historical])].filter(p=>platformPattern.test(p)).sort((a,b)=>a.localeCompare(b,'en-GB',{numeric:true}))){const option=document.createElement('option');option.value=p;option.label=announced.has(p)?t.platformLive:verified.has(p)?t.platformVerified:t.platformReference;dl.append(option);}byId('dd-platform-help').textContent=historical.length?t.platformHistoricalHint:t.platformHint;}
 async function loadPlatformChoices(){if(signingOut)return;platformAbort?.abort();const stationId=station.value;fillPlatformChoices(stationId);if(!stationId)return;const ac=new AbortController();platformAbort=ac;try{const result=await get(api+'platforms?'+new URLSearchParams({station:stationId}),ac.signal);if(!ac.signal.aborted&&member&&mode==='platform'&&station.value===stationId)fillPlatformChoices(stationId,result.platforms||[]);}catch(e){if(!ac.signal.aborted&&member&&(e.status===401||e.status===403))setPublic(t.noAuth);}finally{if(platformAbort===ac)platformAbort=null;}}
 const stationChoices=()=>({tube:catalogue.tube,tram:catalogue.tram,platform:catalogue.railPlatforms,concourse:catalogue.rail})[mode]??[];
 const tramTimetable=byId('dd-tram-timetable');
 function setMode(next){if(!member||signingOut)return;cancel();mode=next;latest=null;root.querySelectorAll('#dd-modes [data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));const s=modeSelections[mode],isTube=mode==='tube',isPlatform=mode==='platform',isTram=mode==='tram';
  byId('dd-station-label').textContent=isTram?t.tramStop:t.station;tramTimetable.hidden=!isTram;
  byId('dd-station-field').hidden=mode==='status';byId('dd-line-field').hidden=!isTube;byId('dd-direction-field').hidden=!isTube;byId('dd-platform-field').hidden=!isPlatform;byId('dd-count').hidden=mode!=='concourse';byId('dd-pause').hidden=!isPlatform&&mode!=='concourse';
  station.disabled=false;line.disabled=false;direction.disabled=false;platform.disabled=false;
  if(mode!=='status'){const choices=stationChoices();selectOptions(station,choices,s.station);station.disabled=!choices.length;}
  if(isTube){syncLines();line.disabled=!station.value;direction.disabled=!line.value;catalogueMessage.textContent=catalogue.tubeUnavailable?(catalogue.tubeUnavailableReason==='source_rate_limited'?t.rateLimited:t.catalogueUnavailable):'';}else catalogueMessage.textContent='';
  if(isPlatform){platform.value=s.platform||'';fillPlatformChoices(station.value);if(!platform.value)loadPlatformChoices();}
  byId('dd-active-shell').dataset.mode=mode;active?.destroy();active=createDisplay(byId('dd-canvas'),{mode,count,tramLabels:t.tramDisplay});syncPause();controlCount();refreshMember(true);interval=setInterval(()=>refreshMember(false),mode==='tube'?20000:30000);
 }
 function selection(){const s={mode};if(mode==='status')return s;if(!station.value)return null;s.station=station.value;if(mode==='tube'){if(!line.value||!direction.value)return null;s.line=line.value;s.direction=direction.value;}if(mode==='platform'){const p=platform.value.trim().toUpperCase();if(!platformPattern.test(p))return null;s.platform=p;}return s;}
 function remember(s){if(s){const {mode,...fields}=s;modeSelections[mode]=fields;}}
 function selectedTitle(s){if(s.mode==='status')return t.status;const name=station.selectedOptions[0]?.textContent||'';return s.mode==='platform'?`${name} · ${t.platformLabel} ${s.platform}`:s.mode==='tube'?`${name} · ${line.selectedOptions[0]?.textContent||''} · ${direction.selectedOptions[0]?.textContent||''}`:name;}
 function fillDetails(board){const list=byId('dd-details');list.replaceChildren();for(const r of board.rows??[]){const li=document.createElement('li');li.textContent=[r.scheduled,r.destination||r.line,board.mode==='tram'?(r.scheduled?'':countdownValue(r,t.tramDisplay)):r.scheduled?status(r):r.status,...stationCalls(r),r.reason].filter(Boolean).join(' · ');list.append(li);}}
 function syncDirections(board){if(mode!=='tube'||!board.directions)return;for(const option of direction.options){const val=board.directions[option.value];if(val)option.textContent=val;}}
 async function refreshMember(changed){if(!member||signingOut||document.hidden&&!changed)return;const s=selection();if(!s){if(changed){abort?.abort();abort=null;latest=null;requestVersion++;byId('dd-details').replaceChildren();byId('dd-active-title').textContent='';}message.textContent=mode==='tube'?(catalogue.tubeUnavailableReason==='source_rate_limited'?t.rateLimited:t.catalogueUnavailable):mode==='platform'?t.choosePlatform:t.waiting;active.update({mode,rows:[],loading:true});return;}remember(s);if(abort&&!changed)return;if(changed){abort?.abort();latest=null;active.update({mode,rows:[],loading:true});message.textContent=t.waiting;byId('dd-details').replaceChildren();}
 const ac=new AbortController(),version=++requestVersion;abort=ac;byId('dd-active-title').textContent=selectedTitle(s);
 if(s.mode==='tram')tramTimetable.href='https://tfl.gov.uk/tram/timetable/tram?fromId='+encodeURIComponent(s.station);
 try{const board=await get(api+'board?'+new URLSearchParams(s),ac.signal);if(!member||version!==requestVersion||ac.signal.aborted)return;if(board.unavailable&&latest&&!latest.unavailable){message.textContent=t.stale;message.classList.add('dd-outage');return;}latest=board;active.update(board);displayMessage(message,board);fillDetails(board);syncDirections(board);byId('dd-active-title').textContent=selectedTitle(s);if(mode==='platform'&&!board.unavailable){platformAbort?.abort();platformAbort=null;fillPlatformChoices(s.station,board.platforms||[]);}}catch(e){if(ac.signal.aborted||version!==requestVersion)return;if(e.status===401||e.status===403){setPublic(t.noAuth);return;}message.textContent=latest?t.stale:t.unavailable;message.classList.add('dd-outage');if(!latest)active.update({mode,rows:[],unavailable:true});}finally{if(abort===ac)abort=null;}}
 async function tryMember(){
  if(memberCheck||member||signingOut)return;memberCheck=true;const version=authVersion,ac=new AbortController();memberAbort=ac;let signedIn=false;
  try{
   const sess=await get('/api/account/session',ac.signal);if(version!==authVersion||signingOut)return;
   signedIn=Boolean(sess.member);
   if(sess.member?.profile?.state!=='active'){setPublic(signedIn?t.accountRestricted:undefined,signedIn);return;}
   showAccount(true);
   const data=await get(api+'catalogue',ac.signal);if(version!==authVersion||signingOut)return;
   catalogue=data;cancel();destroyPreviews();member=true;publicView.hidden=true;showAccount(true);memberView.hidden=false;setMode('tube');
  }catch(e){if(version===authVersion&&!signingOut)setPublic(e.status===401||e.status===403?t.noAuth:signedIn?t.unavailable:undefined,signedIn&&e.status!==401&&e.status!==403);}finally{if(memberAbort===ac)memberAbort=null;memberCheck=false;}
 }
 logout.addEventListener('click',async()=>{
  if(preview||signingOut||memberAccess.hidden)return;
  signingOut=true;authVersion++;memberAbort?.abort();logout.disabled=true;cancel();
  let success=false;
  try{
   const response=await fetch('/api/account/logout',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({allSessions:false})});
   if(!response.ok&&response.status!==401)throw new Error('sign_out_failed');
   if(response.ok)await response.json();
   success=true;
  }catch{accountMessage.textContent=t.logoutError;}
  finally{
   signingOut=false;logout.disabled=false;
   if(success){setPublic(t.signedOut);access.querySelector('a').focus();}
   else if(member){refreshMember(false);interval=setInterval(()=>refreshMember(false),mode==='tube'?20000:30000);}
   else{refreshTeasers();interval=setInterval(refreshTeasers,30000);}
  }
 });
 function syncPause(){const b=byId('dd-pause');b.textContent=active?.isPaused()?t.resume:t.pause;b.setAttribute('aria-pressed',String(Boolean(active?.isPaused())));}
 byId('dd-modes').addEventListener('click',e=>{const b=e.target.closest('button[data-mode]');if(b)setMode(b.dataset.mode);});
 station.addEventListener('change',()=>{if(mode==='tube'){modeSelections.tube.station=station.value;syncLines();}if(mode==='platform'){platform.value='';modeSelections.platform={station:station.value,platform:''};loadPlatformChoices();}refreshMember(true);});
 line.addEventListener('change',()=>refreshMember(true));direction.addEventListener('change',()=>refreshMember(true));platform.addEventListener('change',()=>refreshMember(true));platform.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();refreshMember(true);}});
 byId('dd-count').addEventListener('click',e=>{const b=e.target.closest('button[data-count]');if(!b)return;count=Number(b.dataset.count);active?.count(count);controlCount();});
 byId('dd-pause').addEventListener('click',()=>{if(!active)return;active.pause(!active.isPaused());syncPause();});
 // Native fullscreen is preferable, but iPhone and in-app browsers may not
 // expose it for a canvas/container. A viewport-filling display mode is always available.
 const full=byId('dd-fullscreen'),screen=byId('dd-active');
 let screenFallback=false,screenPending=false,screenControlsTimer=0;
 const nativeScreen=()=>document.fullscreenElement||document.webkitFullscreenElement||document.webkitCurrentFullScreenElement;
 const screenEnabled=()=>screenFallback||nativeScreen()===screen;
 function hideScreenControls(){clearTimeout(screenControlsTimer);screenControlsTimer=0;screen.classList.remove('dd-screen-controls');if(screenEnabled()&&document.activeElement===full)screen.focus({preventScroll:true});}
 function revealScreenControls(keyboard=false){
  if(!screenEnabled())return;
  clearTimeout(screenControlsTimer);screen.classList.add('dd-screen-controls');
  if(keyboard)full.focus({preventScroll:true});
  // Leave the exit visible while a keyboard user is focused on it.
  screenControlsTimer=setTimeout(()=>{if(document.activeElement!==full||!full.matches(':focus-visible'))hideScreenControls();},4000);
 }
 function syncScreen(){
  const enabled=screenEnabled(),wasEnabled=screen.classList.contains('dd-screen-mode');
  screen.classList.toggle('dd-screen-mode',enabled);
  screen.classList.toggle('dd-screen-fallback',screenFallback);
  document.documentElement.classList.toggle('dd-screen-lock',screenFallback);
  document.body.classList.toggle('dd-screen-lock',screenFallback);
  if(enabled){screen.setAttribute('role','dialog');screen.setAttribute('aria-modal','true');screen.setAttribute('aria-label',t.member);}
  else {screen.removeAttribute('role');screen.removeAttribute('aria-modal');screen.removeAttribute('aria-label');}
  full.textContent=enabled?t.exitFullscreen:t.fullscreen;
  full.setAttribute('aria-pressed',String(enabled));
  if(enabled!==wasEnabled){hideScreenControls();if(enabled)screen.focus({preventScroll:true});else if(member)full.focus({preventScroll:true});}
 }
 function useScreenFallback(){if(!member||nativeScreen()===screen)return;screenFallback=true;syncScreen();}
 function leaveScreen(restoreFocus=true){
  if(screenFallback){screenFallback=false;syncScreen();if(restoreFocus&&member)full.focus({preventScroll:true});}
  if(nativeScreen()===screen){const exit=document.exitFullscreen||document.webkitExitFullscreen||document.webkitCancelFullScreen;try{Promise.resolve(exit?.call(document)).catch(()=>{});}catch{}}
 }
 async function enterScreen(){
  if(!member||screenPending)return;
  const request=(document.fullscreenEnabled!==false&&screen.requestFullscreen)||((document.webkitFullscreenEnabled!==false)&&screen.webkitRequestFullscreen);
  if(!request){useScreenFallback();return;}
  screenPending=true;
  try{
   const result=request.call(screen);
   if(result&&typeof result.then==='function')await result;
   else await new Promise(resolve=>setTimeout(resolve,300)); // legacy WebKit reports via its event
   if(!member){leaveScreen(false);return;}
   if(nativeScreen()===screen)syncScreen();else useScreenFallback();
  }catch{useScreenFallback();}finally{screenPending=false;}
 }
 full.addEventListener('click',()=>{if(screenEnabled())leaveScreen();else enterScreen();});
 // A touch/click anywhere on the display reveals only the exit button. The
 // entry button's own click must never reveal the controls on first entry.
 screen.addEventListener('click',e=>{if(screenEnabled()&&!e.target.closest('.dd-actions'))revealScreenControls();});
 full.addEventListener('blur',()=>{if(screenEnabled()&&screen.classList.contains('dd-screen-controls'))revealScreenControls();});
 function onNativeScreenChange(){if(nativeScreen()===screen)screenFallback=false;syncScreen();if(!member&&nativeScreen()===screen)leaveScreen(false);}
 document.addEventListener('fullscreenchange',onNativeScreenChange);document.addEventListener('webkitfullscreenchange',onNativeScreenChange);
 document.addEventListener('keydown',e=>{
  if(!screenEnabled())return;
  if(e.key==='Escape'){e.preventDefault();leaveScreen();return;}
  if(e.key==='Tab'){e.preventDefault();revealScreenControls(true);}
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden)return;if(member)refreshMember(false);else{tryMember();refreshTeasers();}});window.addEventListener('pageshow',event=>{if(event.persisted&&!member)tryMember();});
 controlCount();tryMember();
}

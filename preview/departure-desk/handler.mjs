// Isolated review environment only. Never import this file into the production Worker.
import {handleDepartureDesk} from '../../worker/departure-desk/index.mjs';
import {createProviders} from '../../worker/departure-desk/providers.mjs';
const cookieName='__Host-la_dd_preview';
const encoder=new TextEncoder();
const EN='/departure-desk/',IT='/it/strumenti/tabelloni-partenze/';
const allowedRoutes=new Set([EN,IT]);
const baseHeaders={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const headers=(extra={})=>({...baseHeaders,...extra});
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const equal=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let mismatch=0;for(let i=0;i<a.length;i++)mismatch|=a.charCodeAt(i)^b.charCodeAt(i);return mismatch===0;};
const cookie=(value,maxAge)=>cookieName+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+maxAge;
const json=(value,status=200)=>Response.json(value,{status,headers:headers()});
// Native form navigation under no-referrer may send Origin: null; allow
// same-origin referrers on HTML only so login/logout keep strict CSRF checks.
// No referrer is sent to external sites. API/static responses remain no-referrer.
const html=(value,status=200,extra={})=>new Response(value,{status,headers:headers({'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'same-origin',...extra})});
const redirect=(path,extra={})=>new Response(null,{status:303,headers:headers({Location:path,...extra})});
function options(env){const expiry=Number(env.LA_DD_PREVIEW_EXPIRES_AT);const key=env.LA_DD_PREVIEW_SESSION_KEY;return typeof key==='string'&&/^[a-f0-9]{64}$/.test(key)&&Number.isSafeInteger(expiry)?{key,expiry}:null;}
async function signature(key,value){const k=await crypto.subtle.importKey('raw',encoder.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);return hex(await crypto.subtle.sign('HMAC',k,encoder.encode(value)));}
export async function reviewerCode(key){return (await signature(key,'departure-desk-reviewer-code-v1')).slice(0,32);}
async function session(request,env,now){const config=options(env);if(!config||config.expiry<=now)return false;const raw=(request.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);if(!raw||raw.length>150)return false;const [until,nonce,mac,...rest]=raw.split('.');if(rest.length||!/^\d{13}$/.test(until)||! /^[a-f0-9]{32}$/.test(nonce||'')||! /^[a-f0-9]{64}$/.test(mac||'')||Number(until)<=now||Number(until)>config.expiry)return false;return equal(mac,await signature(config.key,'session:'+until+':'+nonce));}
const accessPath=locale=>locale==='it'?'/preview/access/?lang=it':'/preview/access/';
const lang=url=>url.searchParams.get('lang')==='it'?'it':'en';
function loginPage(locale,error=false){const it=locale==='it';return '<!doctype html><html lang="'+locale+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>'+ (it?'Accesso anteprima':'Preview access')+'</title><style>body{font:16px system-ui;background:#f2f4ef;color:#25382b;padding:24px;max-width:480px;margin:5vh auto}label,input,button{display:block;width:100%;box-sizing:border-box}input,button{font:inherit;padding:12px;margin:8px 0 16px}button{background:#315943;color:white;border:0;border-radius:4px}a{color:#315943}</style><h1>'+(it?'Accesso temporaneo all’anteprima':'Temporary reviewer access')+'</h1><p>'+(it?'Usa esclusivamente il codice temporaneo dell’anteprima. Non inserire la password del tuo account London Advanced.':'Enter the temporary preview code only. Do not enter your London Advanced account password.')+'</p>'+(error?'<p role="alert">'+(error==='origin'?(it?'Apri direttamente l’anteprima in una nuova scheda e riprova.':'Open the preview directly in a new browser tab and try again.'):(it?'Codice non valido o scaduto.':'Invalid or expired preview code.'))+'</p>':'')+'<form method="post" action="'+accessPath(locale)+'"><label for="code">'+(it?'Codice anteprima':'Preview code')+'</label><input id="code" name="code" type="password" maxlength="32" autocomplete="off" required><button>'+(it?'Accedi':'Enter preview')+'</button></form><a href="'+(it?IT:EN)+'">'+(it?'Torna ai tabelloni':'Back to the boards')+'</a></html>';}
function adaptPage(source,locale,active,assets){const it=locale==='it';const own=new Set([EN,IT,'/styles.css','/journal.css','/journal.js','/assets/favicon.svg','/departure-desk/departure-desk.css']);let page=source.replace(/href="\/(?!\/)([^"]*)"/g,(match,tail)=>{const path='/'+tail;if(['/account/','/it/account/','/account/?from=departure-desk','/it/account/?from=departure-desk'].includes(path))return 'href="'+accessPath(locale)+'"';return own.has(path)||Object.hasOwn(assets,path)?match:'href="https://www.londonadvanced.com'+path+'"';});
 const banner='<aside style="background:#e8eee8;color:#284733;padding:10px 16px;text-align:center;font:600 14px system-ui">'+(it?'Anteprima isolata — non è il sito pubblico.':'Isolated preview — not the public website.')+(active?' <form method="post" action="/preview/logout/?lang='+locale+'" style="display:inline"><button type="submit" style="font:inherit;color:#284733;background:none;border:0;text-decoration:underline;cursor:pointer">'+(it?'Esci dall’anteprima':'Sign out of preview')+'</button></form>':'')+'</aside>';
 const accessCopy=it?'Per provare le selezioni, usa il codice temporaneo dell’anteprima.':'To test the board selectors, use the temporary reviewer code.';
 const linkCopy=it?'Accesso anteprima':'Preview access';
 page=page.replace('id="departure-desk"','id="departure-desk" data-preview="true"').replace(/(<body[^>]*>)/,'$1'+banner).replace(/(<p id="dd-account-message">)[\s\S]*?(<\/p>)/,'$1'+accessCopy+'$2').replace(/(<a class="dd-button" href="\/preview\/access\/[^"]*">)[\s\S]*?(<\/a>)/,'$1'+linkCopy+'$2');
 return page;
}
export function createPreviewHandler(assets,{now=Date.now,providers,expectedOrigin}={}){
 return async function handle(request,env){
  const url=new URL(request.url);if(expectedOrigin&&url.origin!==expectedOrigin)return json({error:'not_found'},404);
  const ts=now(),path=url.pathname;
  if(path==='/')return redirect(EN);
  if(path==='/preview/access/'){
   const locale=lang(url);
   if(request.method==='GET')return html(loginPage(locale));
   if(request.method!=='POST')return json({error:'method_not_allowed'},405);
   if(request.headers.get('Origin')!==url.origin)return html(loginPage(locale,'origin'),403);
   const config=options(env);if(!config||config.expiry<=ts)return html(loginPage(locale,true),403);
   if(!request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded')||Number(request.headers.get('Content-Length')||0)>256)return json({error:'invalid_request'},400);
   let text;try{text=await request.text();}catch{return json({error:'invalid_request'},400);}
   if(text.length>256)return json({error:'invalid_request'},400);
   const form=new URLSearchParams(text),code=form.get('code');if(form.getAll('code').length!==1||!equal(code,await reviewerCode(config.key)))return html(loginPage(locale,true),401);
   const until=Math.min(config.expiry,ts+86400000),nonce=hex(crypto.getRandomValues(new Uint8Array(16)));
   const mac=await signature(config.key,'session:'+until+':'+nonce);
   return redirect(locale==='it'?IT:EN,{'Set-Cookie':cookie(until+'.'+nonce+'.'+mac,Math.floor((until-ts)/1000))});
  }
  if(path==='/preview/logout/'){
   if(request.method!=='POST'||request.headers.get('Origin')!==url.origin)return json({error:'origin_required'},403);
   return redirect(lang(url)==='it'?IT:EN,{'Set-Cookie':cookie('',0)});
  }
  const authenticate=async req=>json({member:await session(req,env,now())?{profile:{state:'active'}}:null});
  if(path==='/api/account/session')return request.method==='GET'?authenticate(request):json({error:'method_not_allowed'},405);
  if(path.startsWith('/api/account/departure-desk/')){
   const resp=await handleDepartureDesk(request,env,{authenticate,includeReferencePlatforms:true,providers:providers||createProviders(env,{cacheOrigin:expectedOrigin||url.origin})});
   const h=new Headers(resp.headers);h.set('X-Robots-Tag','noindex, nofollow');return new Response(resp.body,{status:resp.status,headers:h});
  }
  if(request.method!=='GET'&&request.method!=='HEAD')return json({error:'method_not_allowed'},405);
  const asset=assets[path];if(!Object.hasOwn(assets,path)||!asset)return json({error:'not_found'},404);
  if(allowedRoutes.has(path))return html(request.method==='HEAD'?'':adaptPage(asset.body,path===IT?'it':'en',await session(request,env,ts),assets));
  const body=request.method==='HEAD'?null:asset.encoding==='base64'?Uint8Array.from(atob(asset.body),c=>c.charCodeAt(0)):asset.body;
  const extra={'Content-Type':asset.type};if(asset.type==='application/pdf')extra['Content-Disposition']='attachment; filename="'+path.split('/').at(-1)+'"';
  return new Response(body,{headers:headers(extra)});
 };
}

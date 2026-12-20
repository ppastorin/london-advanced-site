import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createPreviewHandler,reviewerCode} from '../preview/departure-desk/handler.mjs';
const origin='https://preview.example.com',key='a'.repeat(64),start=Date.parse('2026-12-19T23:00:00Z');
const env={LA_DD_PREVIEW_SESSION_KEY:key,LA_DD_PREVIEW_EXPIRES_AT:String(start+3600000)};
const template='<html><body><p id="dd-account-message">Register</p><a class="dd-button" href="/account/?from=departure-desk">Account</a><a href="/markets/">Markets</a><a href="/it/strumenti/tabelloni-partenze/">Italiano</a></body></html>';
const assets={'/departure-desk/':{body:template,type:'text/html'},'/it/strumenti/tabelloni-partenze/':{body:template,type:'text/html'}};
const api='/api/account/departure-desk/';
let time=start;
const providers={tubeStations:async()=>[],rail:async()=>({rows:[]}),tube:async()=>({rows:[]}),status:async()=>({rows:[]})};
const handle=createPreviewHandler(assets,{now:()=>time,providers,expectedOrigin:origin});
const get=(path,cookie='')=>handle(new Request(origin+path,{headers:{Cookie:cookie}}),env);
const post=(path,body,source=origin)=>handle(new Request(origin+path,{method:'POST',headers:{Origin:source,'Content-Type':'application/x-www-form-urlencoded'},body}),env);
test('preview is noindex, links outside preview go to production and protected API refuses unsigned users',async()=>{
 const r=await get('/departure-desk/');assert.equal(r.status,200);assert.equal(r.headers.get('X-Robots-Tag'),'noindex, nofollow');const page=await r.text();assert.match(page,/Isolated preview/);assert.match(page,/https:\/\/www.londonadvanced.com\/markets\//);assert.match(page,/href="\/preview\/access\/"/);assert.match(page,/href="\/it\/strumenti\/tabelloni-partenze\/"/);
 assert.equal((await get(api+'teasers')).status,200);assert.equal((await get(api+'teasers?station=KGX')).status,400);
 for(const target of ['catalogue','board?mode=concourse&station=KGX','platforms?station=CLJ'])assert.equal((await get(api+target)).status,401);
 assert.equal((await get('/api/account/login')).status,404);
 assert.equal((await get('/api/account/session','__Host-la_member=test')).status,200);
});
test('reviewer access is distinct from production membership, authenticated, origin-restricted and expiring',async()=>{
 const code=await reviewerCode(key);assert.equal(code.length,32);assert.notEqual(code,key);
 assert.equal((await post('/preview/access/','code=wrong')).status,401);
 assert.equal((await post('/preview/access/','code='+code,'https://evil.example.com')).status,403);
 const login=await post('/preview/access/','code='+code);assert.equal(login.status,303);
 const cookie=login.headers.get('Set-Cookie');assert.match(cookie,/__Host-la_dd_preview=/);assert.match(cookie,/Secure; HttpOnly; SameSite=Strict/);
 assert.equal((await get(api+'catalogue',cookie)).status,200);
 assert.equal((await get(api+'board?mode=concourse&station=KGX',cookie)).status,200);
 assert.equal((await get(api+'board?mode=concourse&station=MAN',cookie)).status,400);
 assert.equal((await get(api+'catalogue',cookie.replace(/\.[a-f0-9]{64};/,'.'+'0'.repeat(64)+';'))).status,401);
 const logout=await post('/preview/logout/','');assert.match(logout.headers.get('Set-Cookie'),/Max-Age=0/);
 time=start+3600001;assert.equal((await get(api+'catalogue',cookie)).status,401);assert.equal((await post('/preview/access/','code='+code)).status,403);
});
test('native form pages preserve same-origin Origin without leaking referrers to external sites',async()=>{
 for(const route of ['/preview/access/','/preview/access/?lang=it','/departure-desk/','/it/strumenti/tabelloni-partenze/']){
  const page=await get(route);assert.equal(page.headers.get('Referrer-Policy'),'same-origin');
 }
 assert.equal((await get('/api/account/session')).headers.get('Referrer-Policy'),'no-referrer');
 // A privacy-stripped or cross-site request is still rejected, with readable recovery guidance.
 const blocked=await post('/preview/access/','code=invalid','null');assert.equal(blocked.status,403);assert.match(await blocked.text(),/Open the preview directly in a new browser tab/);
});

test('preview retains same-origin manifest, PDF and icon links and serves binary downloads byte for byte',async()=>{
 const bytes=Uint8Array.from([37,80,68,70,45,0,255,128,10]);
 const route='/departure-desk/';
 const pdf=route+'departure-desk-setup-en.pdf',icon=route+'icon-192.png',manifest=route+'manifest-en.webmanifest';
 const localAssets={...assets,[route]:{type:'text/html',body:'<html><body><link rel="manifest" href="'+manifest+'"><link rel="apple-touch-icon" href="'+icon+'"><a href="'+pdf+'" download>PDF</a></body></html>'},[pdf]:{type:'application/pdf',encoding:'base64',body:Buffer.from(bytes).toString('base64')},[icon]:{type:'image/png',encoding:'base64',body:Buffer.from(bytes).toString('base64')},[manifest]:{type:'application/manifest+json',body:JSON.stringify({display:'standalone',start_url:route})}};
 const handler=createPreviewHandler(localAssets,{now:()=>start,providers,expectedOrigin:origin});
 const response=await handler(new Request(origin+route),env);const page=await response.text();
 for(const path of [pdf,icon,manifest])assert.ok(page.includes('href="'+path+'"'));
 for(const path of [pdf,icon]){const r=await handler(new Request(origin+path),env);assert.equal(r.status,200);assert.deepEqual(new Uint8Array(await r.arrayBuffer()),bytes);assert.equal(r.headers.get('Content-Type'),localAssets[path].type);if(path===pdf)assert.match(r.headers.get('Content-Disposition'),/attachment; filename="departure-desk-setup-en.pdf"/);}
 const h=await handler(new Request(origin+pdf,{method:'HEAD'}),env);assert.equal((await h.arrayBuffer()).byteLength,0);assert.equal(h.headers.get('Content-Type'),'application/pdf');
 const m=await handler(new Request(origin+manifest),env);assert.equal(m.headers.get('Content-Type'),'application/manifest+json');assert.equal((await m.json()).display,'standalone');
 assert.equal((await handler(new Request(origin+api+'catalogue'),env)).status,401);
});

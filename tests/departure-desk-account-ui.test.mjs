import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildDepartureDesk } from '../scripts/build-departure-desk.mjs';
import { buildMemberAccounts } from '../scripts/build-member-accounts.mjs';
import { copy as ddCopy } from '../departure-desk/copy.mjs';
import { copy as accountCopy } from '../members/copy.mjs';

test('bilingual Departure Desk pages have separate guest and initially hidden member account controls', async () => {
 const output=await mkdtemp(path.join(tmpdir(),'dd-account-ui-'));
 try {
  await buildDepartureDesk({output});
  await buildMemberAccounts({output,preview:true});
  for(const [locale,dd,account,home] of [['en','departure-desk','account','/'],['it','it/strumenti/tabelloni-partenze','it/account','/it/']]){
   const page=await readFile(path.join(output,dd,'index.html'),'utf8');
   const guest=page.match(/<div class="dd-access" id="dd-access">[\s\S]*?<\/div>/)?.[0];
   const member=page.match(/<div class="dd-access" id="dd-member-access" hidden>[\s\S]*?<\/div>/)?.[0];
   assert.ok(guest?.includes(ddCopy[locale].accountLink));
   assert.ok(member?.includes(ddCopy[locale].myAccount));
   assert.ok(member?.includes('href="/'+account+'/?from=departure-desk"'));
   assert.ok(member?.includes('id="dd-logout">'+ddCopy[locale].logout+'</button>'));
   assert.match(page,/id="dd-member" hidden/);
   const accountPage=await readFile(path.join(output,account,'index.html'),'utf8');
   assert.ok(accountPage.includes('<h1>'+accountCopy[locale].title+'</h1>'));
   assert.ok(accountPage.includes('<p>'+accountCopy[locale].description+'</p>'));
   assert.ok(accountPage.includes('id="account-return" href="'+home+'"'));
   assert.match(accountPage,/data-logout="local"/);
  }
 } finally {await rm(output,{recursive:true,force:true});}
});

// Exercise the actual browser module with a minimal DOM and controlled HTTP responses.
// This is a behavioural regression test, not a responsive-layout or real-session test.
test('Departure Desk account state, server sign-out and access failure handling', async () => {
 const fixedBoards=await import('../departure-desk/board-constants.mjs').then(m=>m.fixedBoards);
 const globals=['document','window','matchMedia','requestAnimationFrame','cancelAnimationFrame','fetch','setInterval','clearInterval'];
 const previous=Object.fromEntries(globals.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 function node(){
  const children=[],listeners={},classes=new Set();
  return {children,listeners,dataset:{},hidden:false,disabled:false,textContent:'',value:'',
   classList:{contains:x=>classes.has(x),add:x=>classes.add(x),remove:x=>classes.delete(x),toggle(x,on){on?classes.add(x):classes.delete(x);}},
   append(x){children.push(x);if(children.length===1)this.value=x.value;},replaceChildren(){children.length=0;this.value='';},
   get selectedOptions(){return children.filter(x=>x.value===this.value);},get options(){return children;},
   setAttribute(){},removeAttribute(){},addEventListener(type,fn){listeners[type]=fn;},focus(){this.focused=true;},
   getContext:()=>new Proxy({},{get:()=>()=>{},set:()=>true}),closest:()=>node(),querySelector:()=>node(),querySelectorAll:()=>[]};
 }
 const waitFor=async condition=>{for(let i=0;i<100&&!condition();i++)await new Promise(r=>setImmediate(r));assert.ok(condition(),'client state did not settle');};
 try {
  for(const locale of ['en','it']){
   for(const initial of ['guest','member','catalogue-failure','catalogue-pending','expired','preview']){
    const nodes=new Map(),find=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);};
    const root=node();root.dataset={locale,preview:initial==='preview'?'true':'false'};
    const teaser=['tube','platform','concourse'].map(mode=>{const el=node();el.dataset.teaser=mode;return el;});
    root.querySelector=q=>q.startsWith('#')?find(q.slice(1)):find(q);
    root.querySelectorAll=q=>q==='[data-teaser]'?teaser:[];
    const anchor=node();find('dd-access').querySelector=q=>{assert.equal(q,'a');return anchor;};
    find('dd-member-access').hidden=true;find('dd-member').hidden=true;
    const doc={hidden:false,documentElement:node(),body:node(),querySelector:()=>root,createElement:()=>node(),addEventListener(){}};
    let signedIn=initial!=='guest',logoutFailure=false,logoutCalls=0;
    Object.assign(globalThis,{document:doc,window:node(),matchMedia:()=>({matches:false}),requestAnimationFrame:()=>1,cancelAnimationFrame:()=>{},setInterval:()=>1,clearInterval:()=>{},
     fetch:async(url,options)=>{
      if(url==='/api/account/session')return Response.json({member:signedIn?{profile:{state:'active'}}:null});
      if(url.endsWith('/catalogue')&&initial==='catalogue-pending')return new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>reject(new Error('aborted')),{once:true}));
      if(url.endsWith('/catalogue'))return initial==='catalogue-failure'?Response.json({error:'source_unavailable'},{status:503}):Response.json({tube:[{id:fixedBoards.tube.station,name:'Baker Street',lines:['bakerloo']}],rail:[],railPlatforms:[]});
      if(url.includes('/board?'))return initial==='expired'?Response.json({error:'sign_in_required'},{status:401}):Response.json({mode:'tube',rows:[]});
      if(url.endsWith('/teasers'))return Response.json({boards:{}});
      if(url.endsWith('/logout')){
       logoutCalls++;assert.equal(options.method,'POST');assert.equal(options.credentials,'same-origin');assert.deepEqual(JSON.parse(options.body),{allSessions:false});
       if(logoutFailure)return Response.json({error:'sign_out_failed'},{status:503});
       signedIn=false;return Response.json({});
      }
      throw Error('unexpected request '+url);
     }});
    await import('../departure-desk/app.mjs?test='+locale+'-'+initial);
    if(initial==='guest'||initial==='expired'){
     await waitFor(()=>find('dd-account-message').textContent===(initial==='guest'?ddCopy[locale].account:ddCopy[locale].noAuth));
     assert.equal(find('dd-member').hidden,true);assert.equal(find('dd-member-access').hidden,true);assert.equal(find('dd-access').hidden,false);continue;
    }
    if(initial==='preview'){
     await waitFor(()=>!find('dd-member').hidden);
     assert.equal(find('dd-member-access').hidden,true);assert.equal(find('dd-access').hidden,true);continue;
    }
    await waitFor(()=>!find('dd-member-access').hidden&&(initial!=='member'||!find('dd-member').hidden)&&(initial!=='catalogue-failure'||find('dd-member-account-message').textContent===ddCopy[locale].unavailable));
    assert.equal(find('dd-access').hidden,true);
    assert.equal(find('dd-member').hidden,initial!=='member');
    logoutFailure=true;await find('dd-logout').listeners.click();
    assert.equal(find('dd-member-account-message').textContent,ddCopy[locale].logoutError);
    assert.equal(find('dd-member-access').hidden,false);
    logoutFailure=false;await find('dd-logout').listeners.click();
    assert.equal(logoutCalls,2);
    assert.equal(find('dd-member-access').hidden,true);assert.equal(find('dd-member').hidden,true);
    assert.equal(find('dd-access').hidden,false);assert.equal(find('dd-account-message').textContent,ddCopy[locale].signedOut);
    assert.equal(anchor.focused,true);
   }
  }
 } finally {
  for(const k of globals){if(previous[k])Object.defineProperty(globalThis,k,previous[k]);else delete globalThis[k];}
 }
});

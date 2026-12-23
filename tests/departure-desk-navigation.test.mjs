import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {addDepartureDeskNavigation} from '../scripts/departure-desk-navigation.mjs';

for (const [file,route,anchor,label] of [
  ['index.html','/departure-desk/','/world-cuisines/','Departure Desk'],
  ['it/index.html','/it/strumenti/tabelloni-partenze/','/it/cucine-del-mondo/','Tabelloni delle partenze']
]) {
  test('home page menu includes localized Departure Desk on desktop and mobile: '+file,async()=>{
    const page=await readFile('dist/'+file,'utf8');
    const header=page.match(/<header class="site-nav">[\s\S]*?<\/header>/)[0];
    const count=(string)=>header.split(string).length-1;
    assert.equal(count(`href="${route}"`),2);
    assert.equal(count(`href="${anchor}"`),2);
    assert.equal(count(`data-track="app-menu:${label}"`),2);
    assert.equal(addDepartureDeskNavigation(page,file),page);
    assert.equal(addDepartureDeskNavigation(page,'studio/index.html'),page);
    const before=page.replaceAll(new RegExp(`<a href="${route}"[^>]*>[\\s\\S]*?<\\/a>`,'g'),'');
    const repaired=addDepartureDeskNavigation(before,file).match(/<header class="site-nav">[\s\S]*?<\/header>/)[0];
    assert.equal(repaired.split(`href="${route}"`).length-1,2);
  });
}
test('Meteo Dress mirrors the Italian home page Tools menus',async()=>{
 const html=await readFile('dist/meteo-dress/index.html','utf8');
 const homepage=await readFile('dist/it/index.html','utf8');
 const desktop=html.match(/<div class="portal-dropdown-panel portal-tools-panel">([\s\S]*?)<\/div>/)?.[1];
 const mobile=html.match(/<strong>Strumenti<\/strong>([\s\S]*?)<strong>Esplora<\/strong>/)?.[1];
 const home=homepage.match(/<div class="nav-menu-panel tools-menu-panel">([\s\S]*?)<\/div>/)?.[1];
 const routes=panel=>[...panel.matchAll(/href="([^"]+)"/g)].map(([,href])=>href);
 assert.deepEqual(routes(desktop),routes(home));
 assert.deepEqual(routes(mobile),routes(home));
 assert.equal(addDepartureDeskNavigation(html,'meteo-dress/index.html'),html);
});

test('both homepages include a localized Departure Desk card with dedicated board artwork',async()=>{
 for(const [file,route,name] of [
  ['index.html','/departure-desk/','Departure Desk'],
  ['it/index.html','/it/strumenti/tabelloni-partenze/','Tabelloni delle partenze']
 ]){
  const page=await readFile('dist/'+file,'utf8');
  const card=page.match(new RegExp(`<a class="app-card[^"]*" href="${route}"[\\s\\S]*?<\\/a>`))?.[0];
  assert.ok(card,`Missing ${name} card in ${file}`);
  assert.match(card,/class="app-visual visual-departures"/);
  assert.ok(card.includes(`<h3>${name}</h3>`));
 }
 const app=await readFile('dist/app.js','utf8');
 assert.match(app,/departures:\s*'<svg/);
 assert.match(app,/departures:\s*`<svg class="departure-board-graphic"/);
 const css=await readFile('dist/styles.css','utf8');
 assert.match(css,/\.visual-departures \{ --visual-bg: #d9dbd8; \}/);
 assert.doesNotMatch(css,/\.visual-departures \{ --visual-bg: #171b18; \}/);
});

test('every public header with a World Cuisines link has the corresponding localized Departure Desk link in each menu',async()=>{
 const files=await readdir('dist',{recursive:true});
 let checked=0;
 for(const relative of files){
  if(!relative.endsWith('.html')||relative.startsWith('studio/'))continue;
  const page=await readFile('dist/'+relative,'utf8');
  const header=page.match(/<header class="(?:site-nav(?: legal-nav)?|portal-nav|search-header|calendar-nav|wtm-nav|photo-nav)">[\s\S]*?<\/header>/)?.[0];
  if(!header)continue;
  const it=/<html\b[^>]*\blang="it(?:-|")/i.test(page);
  const route=it?'/it/strumenti/tabelloni-partenze/':'/departure-desk/';
  const anchor=it?'/it/cucine-del-mondo/':'/world-cuisines/';
  const panels=[...header.matchAll(/<div class="[^"]*\b(?:tools-menu-panel|mobile-menu-panel|portal-tools-panel|portal-mobile-panel)\b[^"]*">([\s\S]*?)<\/div>/g)].map(m=>m[1]);
  for(const menu of panels.length?panels:[header]){
   if(!menu.includes(`href="${anchor}"`)&&!header.includes('class="photo-nav"'))continue;
   assert.equal(menu.split(`href="${route}"`).length-1,1,`Missing or duplicated Departure Desk in ${relative}`);
   checked++;
  }
  assert.equal(addDepartureDeskNavigation(page,relative),page,`Non-idempotent navigation in ${relative}`);
 }
 assert.ok(checked>200,`Too few public navigation surfaces checked: ${checked}`);
});

test('repairs only the missing menu and leaves unrelated headers, body links and Studio unchanged',()=>{
 const anchor='<a href="/world-cuisines/"><span>Restaurants</span><strong>World Cuisines</strong></a>';
 const present='<a href="/departure-desk" class="not-a-route">Other link</a><a href="/departure-desk/">Departure Desk</a>';
 const html=`<html lang="en-GB"><header class="site-nav"><div class="tools-menu-panel">${anchor}${present}</div><div class="mobile-menu-panel">${anchor}</div></header><main>${anchor}</main></html>`;
 const updated=addDepartureDeskNavigation(html,'journal/index.html');
 assert.equal(updated.split('href="/departure-desk/"').length-1,2);
 assert.ok(updated.endsWith(`<main>${anchor}</main></html>`));
 assert.equal(addDepartureDeskNavigation(updated,'journal/index.html'),updated);
 assert.equal(addDepartureDeskNavigation(html,'studio/index.html'),html);
 assert.equal(addDepartureDeskNavigation(html.replace('class="site-nav"','class="demo-header"'),'wtm/demo/index.html'),html.replace('class="site-nav"','class="demo-header"'));
});

test('the active Departure Desk link is marked current in both language menus',async()=>{
 for(const route of ['departure-desk/','it/strumenti/tabelloni-partenze/']){
  const page=await readFile('dist/'+route+'index.html','utf8');
  assert.equal([...page.matchAll(new RegExp(`href="/${route}"[^>]*aria-current="page"`,'g'))].length,2);
 }
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {addDepartureDeskHomeNavigation} from '../scripts/departure-desk-navigation.mjs';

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
    assert.equal(addDepartureDeskHomeNavigation(page,file),page);
    assert.equal(addDepartureDeskHomeNavigation(page,'studio/index.html'),page);
    const before=page.replaceAll(new RegExp(`<a href="${route}"[^>]*>[\\s\\S]*?<\\/a>`,'g'),'');
    assert.equal(addDepartureDeskHomeNavigation(before,file).split(`href="${route}"`).length-1,2);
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
 assert.equal(addDepartureDeskHomeNavigation(html,'meteo-dress/index.html'),html);
});

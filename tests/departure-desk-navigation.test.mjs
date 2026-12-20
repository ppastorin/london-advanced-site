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

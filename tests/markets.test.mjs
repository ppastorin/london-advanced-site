import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {addDays,calendarDays,day,expandMarkets,filterMarkets,londonToday,monthEnd,rangeBounds,validateFeed,weekendRange} from '../markets/engine.mjs';
import {marketCard,weekendHighlights} from '../markets/render.mjs';
const feed=JSON.parse(await readFile('content/markets.json','utf8'));
const all=expandMarkets(feed);
test('market data has valid bilingual records, sources, hours and unique stable occurrences',()=>{
 assert.deepEqual(validateFeed(feed),[]);assert.ok(feed.markets.length>=60);
 assert.equal(new Set(all.map(m=>m.occurrenceId)).size,all.length);
 assert.ok(all.some(m=>m.date>'2027-02-28'&&m.evidence==='announced'));
 assert.ok(all.every(m=>!['hounslow','giant-january','big-south-london'].includes(m.id)));
});
test('December flea audit includes the verified organiser, venue and council listings',()=>{
 const ids=['flea-london-hackney-bridge','go-east-strongroom','adams-antiques','bermondsey-antiques','portobello-green','deptford-bric-a-brac','brick-lane-flea','wanstead-vintage-fair','chiswick-antique-vintage','camden-passage','slc-beckenham','stardust-hampstead','bottle-factory-festive-flea','canada-water-craft-flea','diy-christmas-art','independent-ceramics','satanic-flea','second-life-brick-lane','hampstead-antique-collectors','peckham-vintage-kilo','walthamstow-craft-flea','slc-creekside','peckham-salvage-yard'];
 for(const id of ids)assert.ok(feed.markets.some(m=>m.id===id),`missing ${id}`);
 const december=all.filter(m=>m.category==='flea'&&m.date>='2026-12-01'&&m.date<='2026-12-31');
 assert.ok(new Set(december.map(m=>m.id)).size>=18);
 assert.ok(december.length>=60);
 const frock=all.find(m=>m.id==='frock'&&m.date==='2026-12-06');
 assert.equal(frock.start,'11:00');assert.equal(frock.end,'17:30');
 assert.ok(!all.some(m=>m.id==='bermondsey-antiques'&&m.date>='2026-12-24'&&m.date<='2027-01-03'));
 assert.ok(all.some(m=>m.id==='diy-christmas-art'&&m.date==='2026-12-12'));
 assert.ok(all.some(m=>m.id==='peckham-salvage-yard'&&m.date==='2027-01-17'));
 assert.ok(!all.some(m=>m.id==='peckham-salvage-yard'&&m.date==='2026-12-12'));
 assert.ok(!feed.markets.some(m=>m.id==='go-east-walthamstow-2026-12-12'));
});
test('Columbia Road Flower Market runs every Sunday in the verified coverage',()=>{
 const market=feed.markets.find(m=>m.id==='columbia-road-flower');
 assert.ok(market);assert.equal(market.category,'flowers');assert.deepEqual(market.recurrence.days,[0]);
 const dates=all.filter(m=>m.id===market.id);
 assert.ok(dates.length>=10);assert.ok(dates.every(m=>day(m.date).getUTCDay()===0));
 assert.ok(dates.every(m=>m.start==='08:00'&&m.end==='15:00'));
 assert.ok(!dates.some(m=>m.date>='2026-12-24'&&m.date<='2027-01-03'));
});
test('winter breaks and holiday uncertainty never become invented recurring events',()=>{
 for(const id of ['kew','chiswick-flower'])assert.ok(!all.some(m=>m.id===id&&m.date.startsWith('2027-01')));
 assert.ok(!all.some(m=>m.id==='bootyfull'&&m.date>'2026-12-13'&&m.date<'2027-02-07'));
 assert.ok(all.some(m=>m.id==='bootyfull'&&m.date==='2027-02-07'&&m.evidence==='announced'));
 assert.ok(!all.some(m=>m.evidence==='regular'&&m.date>='2026-12-24'&&m.date<='2027-01-03'));
 assert.ok(all.some(m=>m.id==='duck-chiswick'&&m.date==='2026-12-24'&&m.evidence==='announced'));
 assert.ok(!all.some(m=>m.evidence==='regular'&&m.date>feed.coverageEnd));
});
test('confirmed Christmas and New Year openings replace the blanket holiday gap',()=>{
 const holiday=all.filter(m=>m.date>='2026-12-25'&&m.date<='2027-01-03');
 assert.ok(!holiday.some(m=>m.date==='2026-12-25'));
 assert.deepEqual([...new Set(holiday.map(m=>m.date))],[
  '2026-12-26','2026-12-27','2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03'
 ]);
 assert.ok(holiday.every(m=>m.evidence==='announced'));
 for(const date of ['2026-12-26','2026-12-27','2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03'])assert.ok(holiday.some(m=>m.id==='greenwich'&&m.date===date));
 for(const id of ['lfm-balham','lfm-ealing','lfm-notting-hill','lfm-parliament-hill','lfm-pimlico-road','lfm-south-kensington','lfm-twickenham','lfm-west-hampstead','lfm-wimbledon'])assert.ok(holiday.some(m=>m.id===id&&m.date==='2027-01-02'));
 for(const id of ['lfm-blackheath','lfm-highbury','lfm-kensington','lfm-islington','lfm-marylebone','lfm-queens-park','lfm-walthamstow'])assert.ok(holiday.some(m=>m.id===id&&m.date==='2027-01-03'));
 assert.ok(holiday.some(m=>m.id==='crystal-food'&&m.date==='2027-01-02'));
 assert.ok(holiday.some(m=>m.id==='camden-passage'&&m.date==='2027-01-02'));
 assert.ok(holiday.some(m=>m.id==='horniman'&&m.date==='2026-12-27'));
 assert.equal(holiday.filter(m=>m.id==='old-spitalfields-daily').length,7);
 assert.equal(holiday.filter(m=>m.id==='borough-market-festive').length,6);
 assert.equal(holiday.filter(m=>m.id==='southbank-centre-winter-market').length,6);
 assert.equal(holiday.filter(m=>m.id==='winter-by-the-river-2026').length,9);
 assert.ok(holiday.some(m=>m.id==='winter-by-the-river-2026'&&m.date==='2027-01-01'));
 for(const id of ['borough-market-festive','southbank-centre-winter-market','winter-by-the-river-2026'])assert.ok(!holiday.some(m=>m.id===id&&m.date==='2026-12-25'));
 for(const id of ['capital','chiswick-food','growing','tottenham'])assert.ok(!holiday.some(m=>m.id===id));
});
test('announced hours and venue override the same recurring day',()=>{
 const hall=all.filter(m=>m.id==='hall-sun'&&m.date==='2026-12-06');assert.equal(hall.length,1);assert.match(hall[0].venue,/East Lawn/);assert.equal(hall[0].evidence,'announced');
 const horniman=all.find(m=>m.id==='horniman'&&m.date==='2026-12-06');assert.equal(horniman.start,'10:00');assert.equal(horniman.end,'15:00');
});
test('calendar aligns December 2026 and handles leap months and London summer time',()=>{
 const days=calendarDays('2026-12-06');assert.equal(days[0],'2026-11-30');assert.equal(days[6],'2026-12-06');assert.equal(days.at(-1),'2027-01-03');assert.equal(new Set(days).size,days.length);
 assert.equal(monthEnd('2028-02-01'),'2028-02-29');assert.equal(addDays('2027-03-28',1),'2027-03-29');
 assert.equal(londonToday(new Date('2027-06-01T23:30:00Z')),'2027-06-02');
 assert.deepEqual(weekendRange('2026-11-22'),['2026-11-21','2026-11-22']);
});
test('category, area, multilingual query and date filters combine and hide past days',()=>{
 const result=filterMarkets(all,{query:'Chiswick',category:'carboot',area:'West',from:'2026-12-01',until:'2026-12-31',today:'2026-11-20'});
 assert.deepEqual(result.map(m=>m.id),['chiswick-boot']);
 assert.equal(filterMarkets(all,{query:'Chiswick',category:'carboot',area:'East'}).length,0);
 assert.ok(filterMarkets(all,{query:'produttori',category:'farmers',today:'2027-02-01'}).length);
});
test('date ranges are inclusive, accept one bound and safely reorder reversed bounds',()=>{
 assert.deepEqual(rangeBounds('2026-12-01','2026-12-07'),['2026-12-01','2026-12-07']);
 assert.deepEqual(rangeBounds('2026-12-07','2026-12-01'),['2026-12-01','2026-12-07']);
 assert.deepEqual(rangeBounds('2026-12-03',''),['2026-12-03','2026-12-03']);
 assert.equal(rangeBounds('bad',''),null);
 const result=filterMarkets(all,{from:'2026-12-01',until:'2026-12-07'});
 assert.ok(result.some(m=>m.date==='2026-12-01'));assert.ok(result.some(m=>m.date==='2026-12-07'));
 assert.ok(result.every(m=>m.date>='2026-12-01'&&m.date<='2026-12-07'));
});
test('cards escape untrusted fields and distinguish missing hours and category graphics',()=>{
 const m={...all.find(m=>m.id==='slc-newcross'&&m.date==='2027-03-07'),name:'<img onerror=alert(1)>',description:{en:'<script>bad</script>',it:'Test'}};
 const html=marketCard(m,'en','2026-11-20');assert.ok(!html.includes('<script>'));assert.match(html,/&lt;img/);assert.match(html,/Check organiser for hours/);assert.match(html,/Category illustration/);assert.match(html,/Announced date/);assert.doesNotMatch(html,/undefined/);
});

test('fortnightly refresh extends verified coverage and keeps announced dates separate',()=>{
 assert.equal(feed.updated,'2026-12-18');assert.equal(feed.coverageEnd,'2027-03-31');
 const growing=all.find(m=>m.id==='growing'&&m.date==='2027-03-06');
 assert.equal(growing.start,'10:00');assert.equal(growing.end,'14:30');assert.equal(growing.evidence,'regular');
 assert.ok(all.some(m=>m.id==='hall-sun'&&m.date==='2027-01-03'&&m.evidence==='announced'));
 assert.ok(all.some(m=>m.id==='peckham'&&m.date==='2027-02-14'&&m.evidence==='announced'));
 assert.ok(all.some(m=>m.id==='slc-beckenham-spring'&&m.date==='2027-03-29'&&m.evidence==='announced'));
 assert.ok(all.some(m=>m.id==='adams-antiques'&&m.date==='2027-12-12'&&m.evidence==='announced'));
 assert.ok(!all.some(m=>m.id==='giant'&&m.date==='2027-03-07'));
});
test('bilingual pages are paired, indexable and linked to real related routes',async()=>{
 for(const [locale,route,other] of [['en','markets','it/strumenti/mercati'],['it','it/strumenti/mercati','markets']]) {
  const html=await readFile(`dist/${route}/index.html`,'utf8');
  assert.match(html,new RegExp(`<html lang="${locale==='it'?'it-IT':'en-GB'}"`));
  assert.ok(html.includes(`rel="canonical" href="https://www.londonadvanced.com/${route}/"`));
  assert.ok(html.includes(`class="language-switch" href="/${other}/"`));
  assert.match(html,/application\/ld\+json/);assert.match(html,/og:description/);assert.match(html,/twitter:image/);assert.match(html,/hreflang="x-default"/);
  assert.match(html,/data-market-app/);assert.match(html,/data-markets-fallback/);
  assert.match(html,/id="market-date-from"/);assert.match(html,/id="market-date-until"/);
  assert.doesNotMatch(html,/id="market-date"/);
  const journal=locale==='it'?'mercati-gastronomici-londra-oltre-borough':'london-food-markets-beyond-borough';
  assert.ok(html.includes(`/journal/${journal}/`));
  assert.ok(!html.includes('undefined'));
 }
});
test('support request is prominent, bilingual and not duplicated near the bottom',async()=>{
 const expected={
  en:['markets','Support independent London exploration','Buy me a flat white'],
  it:['it/strumenti/mercati','Sostieni l’esplorazione indipendente di Londra','Offrimi un flat white']
 };
 for(const [locale,[route,message,action]] of Object.entries(expected)) {
  const html=await readFile(`dist/${route}/index.html`,'utf8');
  const introEnd=html.indexOf('</header>');
  const controls=html.indexOf('<section data-market-app');
  const support=html.indexOf('class="sitewide-support sitewide-support--tool-shell"');
  assert.ok(support>introEnd&&support<controls,`${locale} support block must precede the tool controls`);
  assert.ok(html.includes(message));assert.ok(html.includes(`>${action}</a>`));
  assert.equal(html.match(/class="sitewide-support sitewide-support--tool-shell"/g)?.length,1);
  assert.equal(html.match(/href="https:\/\/ko-fi\.com\/paolopastorino"/g)?.length,2,`${locale} should retain only the prominent CTA and footer link`);
 }
});
test('every configured homepage tool icon is defined in both language bundles',async()=>{
 const configured=new Set();
 for(const path of ['dist/content.js','dist/it/content.js']) {
  const content=await readFile(path,'utf8');
  for(const match of content.matchAll(/["']?icon["']?\s*:\s*["']([^"']+)["']/g))configured.add(match[1]);
 }
 for(const path of ['dist/app.js','dist/it/app.js']) {
  const app=await readFile(path,'utf8');
  const block=app.match(/const icons = \{([\s\S]*?)\n\};/)?.[1]||'';
  const defined=new Set([...block.matchAll(/^\s{2}([a-z]+):/gm)].map(match=>match[1]));
  assert.deepEqual([...configured].filter(name=>!defined.has(name)),[],`${path} has configured tools without icons`);
 }
});
test('both homepages, search indexes, menus, article pathways and sitemap include the tool',async()=>{
 for(const [locale,home,route] of [['en','dist/index.html','/markets/'],['it','dist/it/index.html','/it/strumenti/mercati/']]) {
  const html=await readFile(home,'utf8');assert.ok(html.includes(`href="${route}" data-track="app:`));
  const search=JSON.parse(await readFile(`dist/data/search-index.${locale}.json`,'utf8'));
  assert.ok(JSON.stringify(search).includes(route));
  const sitemap=await readFile('dist/sitemap.xml','utf8');assert.ok(sitemap.includes('https://www.londonadvanced.com'+route));
 }
 const article=await readFile('dist/journal/london-food-markets-beyond-borough/index.html','utf8');assert.match(article,/class="markets-article-link"/);
 const itHome=await readFile('dist/it/index.html','utf8');assert.doesNotMatch(itHome,/Twelve focused tools|Independent London guide/);assert.match(itHome,/12 strumenti gratuiti/);assert.equal((itHome.match(/class=\"app-card app-\\d+\"/g)||[]).length,12);
});

test('weekend highlights roll forward, honour holiday exclusions and show one pick per day', () => {
 const saturday = weekendHighlights(all, 'en', '2026-12-12');
 assert.equal(saturday.match(/<time datetime=/g)?.length, 2);
 assert.match(saturday, /datetime="2026-12-12"/);
 assert.match(saturday, /datetime="2026-12-13"/);
 const sunday = weekendHighlights(all, 'it', '2026-12-13');
 assert.doesNotMatch(sunday, /datetime="2026-12-12"/);
 assert.match(sunday, /datetime="2026-12-13"/);
 const holiday = weekendHighlights(all, 'en', '2026-12-26');
 assert.doesNotMatch(holiday, /Regular schedule/);
 assert.match(holiday, /weekend=1#wknd-market-results/);
 assert.match(weekendHighlights([], 'en', '2026-12-26'), /There are no verified picks/);
});

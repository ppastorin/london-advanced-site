import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {parseCsv,intakeCsv,mergeImport} from '../studio/day-trips/import.mjs';
import {handleDayTripsImport} from '../worker/index.mjs';
const catalogue=JSON.parse(await readFile('content/day-trips/catalogue.json','utf8'));
test('CSV accepts BOM, quoted commas, multiline fields, semicolons and names-only input',()=>{
 assert.deepEqual(parseCsv('\uFEFFname,notes\r\n"A, B","two\nlines"'),[['name','notes'],['A, B','two\nlines']]);
 assert.equal(intakeCsv('Petworth\nMidhurst',catalogue).length,2);
 assert.equal(intakeCsv('name;website\nPetworth;https://example.com',catalogue)[0].website,'https://example.com');
});
test('CSV recognises My Maps, existing places and duplicates without mandatory fields',()=>{
 const rows=intakeCsv('WKT,name,description\n"POINT (0.058052 51.407355)",Chislehurst,\n,Petworth,\n,Petworth,',catalogue);
 assert.equal(rows[0].classification,'existing');assert.equal(rows[1].classification,'new');assert.equal(rows[2].classification,'duplicate');
 assert.deepEqual(rows[0].point,[0.058052,51.407355]);
 assert.equal(intakeCsv('notes\nSome discovery to investigate',catalogue).length,1);
});
test('incomplete discoveries are preserved while valid entries become review-only destinations',()=>{
 const rows=intakeCsv('name\nPetworth\nMidhurst',catalogue);
 Object.assign(rows[0],{point:[-.61,50.99],themes:['heritage'],website:'https://example.com'});
 const result=mergeImport(catalogue,rows);
 assert.equal(result.pending.length,1);assert.equal(result.pending[0].name,'Midhurst');
 assert.equal(result.catalogue.destinations.at(-1).access.status,'review');
 assert.equal(catalogue.destinations.some(d=>d.id==='petworth'),false);
 assert.equal(mergeImport(result.catalogue,rows).catalogue.destinations.length,result.catalogue.destinations.length);
});
test('import API rejects unsigned or offsite writes before calling upstream',async()=>{
 const fail=()=>{throw Error('Must not call GitHub');};
 assert.equal((await handleDayTripsImport(new Request('https://www.londonadvanced.com/api/studio/day-trips/import',{method:'POST',body:'{}'}),fail)).status,403);
 assert.equal((await handleDayTripsImport(new Request('https://www.londonadvanced.com/api/studio/day-trips/import',{method:'POST',headers:{Origin:'https://www.londonadvanced.com'},body:'{}'}),fail)).status,401);
});
test('discovery searches Great Britain without the old London bounds',async()=>{
 let searched;
 const response=await handleDayTripsImport(new Request('https://www.londonadvanced.com/api/studio/day-trips/import',{method:'POST',headers:{Origin:'https://www.londonadvanced.com',Authorization:'Bearer test'},body:JSON.stringify({action:'discover',query:'Petworth'})}),async(url)=>{
   if(String(url).includes('api.github.com'))return Response.json({permissions:{push:true}});
   searched=new URL(url);return Response.json([{name:'Petworth',display_name:'Petworth, West Sussex',lat:'50.99',lon:'-.61',type:'town',osm_type:'node',osm_id:1,address:{town:'Petworth'},extratags:{website:'https://example.com'}}]);
 });
 assert.equal(response.status,200);assert.equal(searched.searchParams.get('countrycodes'),'gb');assert.equal(searched.searchParams.has('bounded'),false);
 assert.equal((await response.json()).matches[0].name,'Petworth');
});
test('saving incomplete CSV rows creates a draft batch without changing public catalogue',async()=>{
 const writes=[];
 const response=await handleDayTripsImport(new Request('https://www.londonadvanced.com/api/studio/day-trips/import',{method:'POST',headers:{Origin:'https://www.londonadvanced.com',Authorization:'Bearer test'},body:JSON.stringify({action:'save',filename:'places.csv',candidates:intakeCsv('name\nPetworth',catalogue)})}),async(url,options={})=>{
 const path=new URL(url).pathname;const body=options.body?JSON.parse(options.body):null;
 if(body)writes.push({path,body});
 if(path.endsWith('/london-advanced-site'))return Response.json({permissions:{push:true}});
 if(path.endsWith('/git/ref/heads/main'))return Response.json({object:{sha:'head'}});
 if(path.includes('/git/ref/heads/studio-day-trips/'))return Response.json({message:'Not found'},{status:404});
 if(path.endsWith('/git/commits/head'))return Response.json({tree:{sha:'base'}});
 if(path.includes('/contents/'))return Response.json({content:Buffer.from(JSON.stringify(catalogue)).toString('base64')});
 if(path.endsWith('/git/trees'))return Response.json({sha:'tree'});
 if(path.endsWith('/git/commits'))return Response.json({sha:'commit'});
 if(path.endsWith('/git/refs'))return Response.json({});
 if(path.endsWith('/pulls'))return Response.json({html_url:'https://github.com/ppastorin/london-advanced-site/pull/999'});
 throw Error(path);
 });
 assert.equal(response.status,200);assert.equal((await response.json()).pending,1);
 const tree=writes.find(w=>w.path.endsWith('/git/trees')).body;
 assert.equal(tree.tree.length,1);assert.match(tree.tree[0].path,/^content\/day-trips\/imports\/[a-f0-9]+\.json$/);
 assert.equal(writes.find(w=>w.path.endsWith('/pulls')).body.draft,true);
});

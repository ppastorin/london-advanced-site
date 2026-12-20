// Package only the two generated Departure Desk pages and their exact deployment assets.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
const rows=[
 ['/departure-desk/','dist/departure-desk/index.html','text/html; charset=utf-8'],
 ['/it/strumenti/tabelloni-partenze/','dist/it/strumenti/tabelloni-partenze/index.html','text/html; charset=utf-8'],
 ...['app','catalogue','platform-catalogue','copy','pixels','display'].map(name=>['/departure-desk/'+name+'.mjs','dist/departure-desk/'+name+'.mjs','application/javascript; charset=utf-8']),
 ['/departure-desk/departure-desk.css','dist/departure-desk/departure-desk.css','text/css; charset=utf-8'],
 ...['en','it'].map(lang=>['/departure-desk/manifest-'+lang+'.webmanifest','dist/departure-desk/manifest-'+lang+'.webmanifest','application/manifest+json']),
 ...['en','it'].map(lang=>['/departure-desk/departure-desk-setup-'+lang+'.pdf','dist/departure-desk/departure-desk-setup-'+lang+'.pdf','application/pdf',true]),
 ...[180,192,512].map(size=>['/departure-desk/icon-'+size+'.png','dist/departure-desk/icon-'+size+'.png','image/png',true]),
 ['/styles.css','dist/styles.css','text/css; charset=utf-8'],['/journal.css','dist/journal.css','text/css; charset=utf-8'],['/journal.js','dist/journal.js','application/javascript; charset=utf-8'],['/assets/favicon.svg','dist/assets/favicon.svg','image/svg+xml']
];
const assets=Object.fromEntries(await Promise.all(rows.map(async ([url,path,type,binary])=>[url,binary?{type,encoding:'base64',body:(await readFile(path)).toString('base64')}:{type,body:await readFile(path,'utf8')}])));
await mkdir('.departure-desk-review',{recursive:true});
await writeFile('.departure-desk-review/assets.generated.mjs','export const assets = '+JSON.stringify(assets)+';\n');

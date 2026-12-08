import fs from 'node:fs';

const path='content/markets.json';
const feed=JSON.parse(fs.readFileSync(path,'utf8'));
const checked='2026-12-08';

function market(id) {
  const item=feed.markets.find(entry=>entry.id===id);
  if(!item)throw new Error(`Missing market ${id}`);
  return item;
}

function addDates(id,dates) {
  const item=market(id);
  const byDate=new Map((item.dates||[]).map(entry=>[entry.date,entry]));
  for(const entry of dates)byDate.set(entry.date,entry);
  item.dates=[...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date));
  item.checked=checked;
}

const greenwichDates=['2026-12-26','2026-12-27','2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03'];
addDates('greenwich',greenwichDates.map(date=>({date,start:'10:00',end:'17:30'})));

const lfmSaturday=['lfm-balham','lfm-ealing','lfm-notting-hill','lfm-parliament-hill','lfm-pimlico-road','lfm-south-kensington','lfm-twickenham','lfm-west-hampstead','lfm-wimbledon'];
const lfmSunday=['lfm-blackheath','lfm-highbury','lfm-kensington','lfm-islington','lfm-marylebone','lfm-queens-park','lfm-walthamstow'];
for(const id of lfmSaturday) {
  const item=market(id);
  addDates(id,[{date:'2027-01-02',start:item.recurrence.start,end:item.recurrence.end}]);
}
for(const id of lfmSunday) {
  const item=market(id);
  addDates(id,[{date:'2027-01-03',start:item.recurrence.start,end:item.recurrence.end}]);
}

addDates('crystal-food',[{date:'2027-01-02',start:'10:00',end:'15:00'}]);
addDates('camden-passage',[
  {date:'2027-01-02',start:'08:30',end:'17:30'},
  {date:'2027-01-03',start:'08:30',end:'17:30'}
]);
addDates('horniman',[
  {date:'2026-12-27',start:'10:00',end:'15:00'},
  {date:'2027-01-03',start:'10:00',end:'15:00'}
]);

const spitalfields={
  id:'old-spitalfields-daily',
  name:'Old Spitalfields Daily Market',
  category:'craft',
  area:'East',
  venue:'Old Spitalfields Market, 16 Horner Square, E1 6EW',
  source:'https://oldspitalfieldsmarket.com/journal/our-christmas-2026-new-year-opening-times',
  checked,
  description:{
    en:'Independent market stalls spanning fashion, art, accessories, gifts and food in the covered market hall.',
    it:'Banchi indipendenti di moda, arte, accessori, regali e cibo nel mercato coperto.'
  },
  dates:[
    {date:'2026-12-27',start:'10:00',end:'18:00'},
    {date:'2026-12-28',start:'10:00',end:'18:00'},
    {date:'2026-12-29',start:'10:00',end:'18:00'},
    {date:'2026-12-30',start:'10:00',end:'18:00'},
    {date:'2026-12-31',start:'10:00',end:'17:00'},
    {date:'2027-01-02',start:'10:00',end:'18:00'},
    {date:'2027-01-03',start:'10:00',end:'17:00'}
  ],
  note:{
    en:'Retail market stalls are closed on 25 and 26 December and 1 January.',
    it:'I banchi del mercato sono chiusi il 25 e 26 dicembre e il 1° gennaio.'
  }
};
const existingSpitalfields=feed.markets.findIndex(entry=>entry.id===spitalfields.id);
if(existingSpitalfields===-1)feed.markets.push(spitalfields);
else feed.markets[existingSpitalfields]=spitalfields;

for(const id of ['capital','chiswick-food','growing','tottenham'])market(id).checked=checked;
feed.updated=checked;
fs.writeFileSync(path,JSON.stringify(feed,null,2)+'\n');

console.log('Refreshed confirmed 2026/27 holiday market dates.');

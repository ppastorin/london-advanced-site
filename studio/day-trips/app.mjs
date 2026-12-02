import {intakeCsv} from './import.mjs';
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let catalogue, candidates=[], filename='', token=sessionStorage.getItem('la_media_github_token')||'', popup, busy=false;
const themes=['heritage','culture','nature','hiking','coast','gardens','villages'];
const labels=['History','Culture','Nature','Walks','Coast','Gardens','Villages'];
function message(text,error=false){$('message').hidden=false;$('message').textContent=text;$('message').classList.toggle('error',error);}
function state(){ $('save').disabled=busy||!token||!candidates.some(c=>c.selected);$('discover').disabled=busy||!token||!candidates.length;$('preview').disabled=busy||!catalogue;$('connect').disabled=busy; }
async function api(body){const response=await fetch('/api/studio/day-trips/import',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)});const p=await response.json();if(!response.ok)throw Error(p.message||'Request failed');return p;}
function render(){
  $('results').replaceChildren();
  for(const [i,c] of candidates.entries()){
    const div=document.createElement('article');div.className='row';
    div.innerHTML=`<div class="row-head"><input type="checkbox" aria-label="Select row ${c.row}" ${c.selected?'checked':''} ${['existing','duplicate'].includes(c.classification)?'disabled':''}><strong>${esc(c.name||'Unresolved row '+c.row)}</strong><span class="status">${esc(c.classification)}</span></div><small>${esc(c.match?'Matches '+c.match:c.discoveryStatus||'CSV information retained')}</small><div class="grid"><label>Name or search text<input data-field="name" value="${esc(c.name)}"></label><label>Visitor website<input data-field="website" value="${esc(c.website)}"></label><label>Parent destination (for an attraction)<select data-field="parent"><option value="">Standalone destination</option>${catalogue.destinations.map(d=>`<option value="${esc(d.id)}" ${c.parent===d.id?'selected':''}>${esc(d.name)}</option>`).join('')}</select></label></div><div class="checks">${themes.map((t,n)=>`<label><input type="checkbox" data-theme="${t}" ${c.themes.includes(t)?'checked':''}>${labels[n]}</label>`).join('')}</div><div class="matches"></div><p>${c.point?esc(c.point.join(', ')):'Coordinates not yet found'} ${c.source?`· <a href="${esc(c.source)}" target="_blank" rel="noopener">Location source</a>`:''}</p><details><summary>Original CSV row</summary><pre>${esc(JSON.stringify(c.raw,null,2))}</pre></details>`;
    div.querySelector('.row-head input').addEventListener('change',e=>{c.selected=e.target.checked;state();});
    div.querySelectorAll('[data-field]').forEach(el=>el.addEventListener('change',()=>{c[el.dataset.field]=el.value;}));
    div.querySelectorAll('[data-theme]').forEach(el=>el.addEventListener('change',()=>{c.themes=[...div.querySelectorAll('[data-theme]:checked')].map(e=>e.dataset.theme);}));
    if(c.matches?.length){const select=document.createElement('select');select.className='match';select.setAttribute('aria-label','Choose location for row '+c.row);select.innerHTML='<option value="">Review suggested matches…</option>'+c.matches.map((m,n)=>`<option value="${n}">${esc(m.label)}</option>`).join('');select.addEventListener('change',()=>{if(select.value==='')return;const m=c.matches[Number(select.value)];c.point=c.point||m.point;c.source=m.source;c.website=c.website||m.website;c.name=c.name||m.name;c.themes=c.themes.length?c.themes:(m.themes||[]);c.discoveryStatus='Location confirmed; suggested categories can be edited';c.matches=[];c.discovered=true;render();});div.querySelector('.matches').append(select);}
    $('results').append(div);
  }
  $('summary').textContent=`${candidates.length} rows · ${candidates.filter(c=>c.classification==='existing').length} existing · ${candidates.filter(c=>c.classification==='review').length} possible duplicates · ${candidates.filter(c=>c.classification==='new').length} new`;
  state();
}
$('preview').onclick=async()=>{try{const file=$('file').files[0];if(!file)throw Error('Choose a CSV file.');if(file.size>1_000_000)throw Error('Choose a CSV smaller than 1 MB.');filename=file.name;candidates=intakeCsv(await file.text(),catalogue);if(candidates.length>500)throw Error('Use batches of up to 500 rows.');candidates.forEach(c=>c.selected=!['existing','duplicate','review'].includes(c.classification));render();message('Preview ready. No fields are mandatory. Incomplete rows can be saved for enrichment.');}catch(e){message(e.message,true);}};
$('connect').onclick=()=>{popup=window.open('/api/decap/auth?provider=github','la-csv-auth','width=720,height=760');if(!popup)message('Allow the GitHub sign-in popup.',true);};
window.addEventListener('message',event=>{if(event.origin!==location.origin||event.source!==popup||typeof event.data!=='string')return;if(event.data==='authorizing:github'){popup.postMessage('authorizing:github',event.origin);return;}const prefix='authorization:github:success:';if(event.data.startsWith(prefix)){try{token=JSON.parse(event.data.slice(prefix.length)).token||'';sessionStorage.setItem('la_media_github_token',token);$('auth').textContent='GitHub connected';state();}catch{message('Sign-in response was unreadable.',true);}}});
$('discover').onclick=async()=>{
 busy=true;state();let count=0;
 try{for(const c of candidates.filter(c=>c.selected&&!c.discovered&&!c.matches?.length&&(!c.point||!c.website||!c.themes.length)&&c.name).slice(0,20)){
   message('Finding '+c.name+'…');
   try{const p=await api({action:'discover',query:[c.name,c.address].filter(Boolean).join(', ')});c.matches=p.matches;c.discoveryStatus=p.matches.length?'Review the suggested locations':'No match found — retained for review';}catch(e){c.discoveryStatus=e.message;}
   count++;render();await new Promise(r=>setTimeout(r,1200));
 }message(`${count} locations searched. Choose a suggested match for each row. Run discovery again for another batch; rows with confirmed coordinates are skipped.`);
 }finally{busy=false;state();}
};
$('save').onclick=async()=>{busy=true;state();try{const p=await api({action:'save',filename,candidates:candidates.filter(c=>c.selected)});message(`Saved. ${p.added} complete entries and ${p.pending} incomplete discoveries submitted as a draft.`);const a=document.createElement('a');a.href=p.url;a.textContent='Open saved draft';a.target='_blank';a.rel='noopener';$('message').append(' ',a);candidates.forEach(c=>c.selected=false);render();}catch(e){message(e.message,true);}finally{busy=false;state();}};
fetch('/data/day-trips/catalogue.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Catalogue unavailable');return r.json();}).then(data=>{catalogue=data;state();}).catch(e=>message(e.message,true));
$('auth').textContent=token?'GitHub session available':'Connect GitHub to discover and save';state();

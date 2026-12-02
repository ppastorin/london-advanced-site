// Flexible CSV intake. Incomplete discoveries are deliberately valid draft records.
export function parseCsv(input) {
  const text = String(input).replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/)[0] || '';
  const delimiter = first.includes(';') && !first.includes(',') ? ';' : first.includes('\t') ? '\t' : ',';
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') { if (quoted && text[i + 1] === '"') { cell += '"'; i++; } else quoted = !quoted; }
    else if (!quoted && c === delimiter) { row.push(cell.trim()); cell = ''; }
    else if (!quoted && (c === '\n' || c === '\r')) {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (quoted) throw new Error('The CSV contains an unclosed quoted field.');
  row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
  return rows;
}
const key = value => String(value || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
export const slug = value => String(value || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const columns = {name:['name','title','place','location','destination','nome','luogo'],address:['address','indirizzo','postcode','town','city'],website:['website','url','link','officialurl'],lat:['latitude','lat'],lon:['longitude','lon','lng'],wkt:['wkt','geometry'],description:['description','notes','descrizione'],themes:['themes','categories','feeling','category'],parent:['parent','destinationid','parentdestination']};
export function intakeCsv(csv, catalogue, imported = []) {
  const rows = parseCsv(csv);
  if (!rows.length) throw new Error('The file is empty.');
  const aliases = Object.values(columns).flat();
  const hasHeader = rows[0].some(cell => aliases.includes(key(cell)));
  const headers = hasHeader ? rows.shift() : rows[0].map((_, i) => i ? `column${i+1}` : 'name');
  const lookup = Object.fromEntries(Object.entries(columns).map(([field, names]) => [field, headers.findIndex(h => names.includes(key(h)))]));
  const records = [...catalogue.destinations, ...catalogue.pois, ...imported];
  return rows.map((values, i) => {
    const get = field => lookup[field] >= 0 ? values[lookup[field]] || '' : '';
    const raw = Object.fromEntries(headers.map((h, n) => [h || `column${n+1}`, values[n] || '']));
    const name = get('name') || values.find(v => v && !/^https?:|^POINT\s*\(/i.test(v)) || '';
    const wkt = get('wkt').match(/POINT\s*\(\s*(-?[\d.]+)\s+(-?[\d.]+)\s*\)/i);
    const point = wkt ? [Number(wkt[1]), Number(wkt[2])] : get('lat') && get('lon') ? [Number(get('lon')),Number(get('lat'))] : null;
    const candidate = {row: i + (hasHeader ? 2 : 1), name, address:get('address'), website:get('website'), description:get('description'), point, themes:get('themes').split(/[,;|]/).map(t=>t.trim().toLowerCase()).filter(t=>catalogue.themes.includes(t)), parent:get('parent'), raw};
    const exact = records.find(p => key(p.name) && key(p.name) === key(name));
    const nearby = point && records.find(p => p.point && Math.hypot(p.point[0]-point[0],p.point[1]-point[1]) < .003);
    candidate.classification = exact ? 'existing' : nearby ? 'review' : name || point ? 'new' : 'unresolved';
    candidate.match = exact?.name || nearby?.name || '';
    if (!exact && rows.slice(0,i).some(r => key(r[lookup.name >= 0 ? lookup.name : 0]) === key(name))) candidate.classification='duplicate';
    return candidate;
  });
}
export function mergeImport(catalogue, candidates) {
  const updated = structuredClone(catalogue), pending = [];
  for (const c of candidates) {
    if (['existing','duplicate'].includes(c.classification)) continue;
    const id = slug(c.name);
    if (!id || [...updated.destinations,...updated.pois].some(p=>p.id===id || key(p.name)===key(c.name))) continue;
    let url; try { url = new URL(c.website); } catch {}
    if (!c.point || c.point.length!==2 || !c.point.every(Number.isFinite) || c.point[0]<-8.7 || c.point[0]>2.5 || c.point[1]<49.5 || c.point[1]>61 || url?.protocol!=='https:' || !c.themes?.length || c.themes.some(t=>!catalogue.themes.includes(t)) || (c.parent && !updated.destinations.some(d=>d.id===c.parent))) {pending.push(c); continue;}
    const place={id,name:c.name,point:c.point,themes:c.themes,sourceRows:[],website:url.href};
    if(c.parent) updated.pois.push({...place,destination:c.parent});
    else {updated.destinations.push({...place,access:{status:'review'}}); updated.trips.push({id,visits:[id]});}
  }
  return {catalogue:updated,pending};
}

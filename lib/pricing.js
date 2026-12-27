import {seedTarifs} from './seed.js';
const codes={
  forfaits:[['label','national','region','domain','card','week','day'],['junior','adult','reduced','senior']],
  raquettes:[['label','day'],['walk']],
  location:[['label','half','day'],['classic-low','classic','classic-group','skating-low','skating','skating-group','baby','walk','poles','skis','boots']]
};
// Migration prudente des grilles historiques. Un libellé inconnu ne reçoit pas de prix par déduction.
const defaults=seedTarifs().tables;
export function pricing(data) {
  return {...data,revision:data.revision||0,tables:data.tables.map(t=>{
    if(!codes[t.id])return t;
    const base=defaults.find(b=>b.id===t.id);
    const [cols,rows]=codes[t.id];
    return {...t,columnIds:t.columnIds??t.columns.map(c=>cols[base.columns.indexOf(c)]??null),
      rowIds:t.rowIds??t.rows.map(r=>rows[base.rows.findIndex(b=>b[0]===r[0])]??null)};
  })};
}
export function attachIds(t,raw,bad) {
  const normalized=t.columns.map(x=>x.trim().toLowerCase());
  if(new Set(normalized).size!==normalized.length)throw bad('Deux colonnes ont le même nom.');
  const labels=t.rows.map(row=>row[0].trim().toLowerCase());
  if(labels.some(v=>!v)||new Set(labels).size!==labels.length)throw bad('Libellé de ligne vide ou en double dans '+t.title);
  if(!codes[t.id])return t;
  const [colIds,rowIds]=codes[t.id];
  const migrated=pricing({tables:[t]}).tables[0];
  for(const [key,allowed] of [['rowIds',rowIds],['columnIds',colIds]]){
    const ids=raw[key]??migrated[key];
    if(!Array.isArray(ids)||ids.length!==migrated[key].length ||
      ids.some(v=>v!==null&&!allowed.includes(v))||new Set(ids.filter(Boolean)).size!==ids.filter(Boolean).length)
      throw bad('Repères de calcul ambigus dans '+t.title);
    t[key]=ids;
  }
  if(t.columnIds[0]!=='label')throw bad('Colonne de catégorie manquante');
  return t;
}

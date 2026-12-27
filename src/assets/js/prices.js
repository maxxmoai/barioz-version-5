// Les identifiants survivent aux changements de titres dans l’éditeur.
export function cents(tables,id,row,col) {
  const t=tables.find(x=>x.id===id);
  if(!t?.rowIds||!t.columnIds)return null;
  const i=t.rowIds.indexOf(row), j=t.columnIds.indexOf(col);
  if(i<0||j<=0||i!==t.rowIds.lastIndexOf(row)||j!==t.columnIds.lastIndexOf(col))return null;
  const raw=String(t.rows[i]?.[j]).trim().replace(',','.');
  return /^\d+(\.\d{1,2})?$/.test(raw)?Math.round(Number(raw)*100):null;
}

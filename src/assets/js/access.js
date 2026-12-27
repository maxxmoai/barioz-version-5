// Même règle pour le serveur, le guide et la fiche coach. Horaires de Paris uniquement.
const dayFormat = new Intl.DateTimeFormat('sv-SE', { timeZone:'Europe/Paris' });
const clock = new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Paris',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export const parisDay = (ms = Date.now()) => dayFormat.format(ms);
export const exceptions = [
  {from:'2026-12-25',to:'2026-12-25',show:'2026-12-19'},
  {from:'2027-01-01',to:'2027-01-01',show:'2026-12-26'}
].map(e=>({...e, source:'https://espacenordiquedubarioz.fr/', foyer:false, refuge:false, ski:false}));
export const exceptionFor = date => exceptions.find(e=>e.from<=date && date<=e.to);
export const noticeFor = date => exceptions.find(e=>e.show<=date && date<=e.to);
export const minutes = value => Number(value.slice(0,2))*60+Number(value.slice(3,5));
export function outsideSkiHours(date,start,duration,facts) {
  return exceptionFor(date)?.ski===false || !start || start<facts.opening || start>=facts.closing ||
    minutes(start)+duration>minutes(facts.closing);
}
export function access(data, now=Date.now(), stale=false) {
  const {bulletin:b,conditions:c,settings:{facts:f}}=data;
  const date=parisDay(now), time=clock.format(now);
  const exception=exceptionFor(date);
  const period=time<f.opening?'before':time>=f.closing?'after':'day';
  const unavailable=!!(stale||b?.error);
  const current=!unavailable && (!b || (b.current && b.date===date && now-b.checked<1800000));
  const closed=b?!!(b.shutdown&&b.date===date):c.season==='closed';
  const trails=data.trails.map(t=>{
    const manualExpired=!b && t.status==='open' && t.confirmedDay!==date;
    const restricted=t.kind==='ski' && exception?.ski===false;
    let status=closed?'closed':!current||manualExpired?'unknown':t.status;
    if(restricted) status='closed';
    const accessible=status==='open' && (t.kind!=='ski'||period==='day');
    return {...t,status,accessible};
  });
  return {date,period,current,unavailable,closed,exception,trails};
}
export function trailBadge(t) {
  const ski=t.kind==='ski';
  if(t.status==='unknown') return 'Non renseigné'+(ski?'e':'');
  if(t.status==='closed') return ski?'Fermée':'Fermé';
  return t.accessible ? (ski?'Ouverte':'Ouvert') : 'Ski fermé · damage';
}

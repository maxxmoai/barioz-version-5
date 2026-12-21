import { parse } from 'node-html-parser';
import { seedConditions, seedTrails, SNOW_STATES } from './seed.js';
import * as db from './store.js';

export const source = 'https://espacenordiquedubarioz.fr/enneigement';
const key = 'bulletin:v1';
const interval = 30 * 60_000;
const day = d => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(d);
const clean = s => s.trim().replace(/\s+/g,' ');
const fold = s => clean(s).toLowerCase().replaceAll('œ','oe').normalize('NFD').replace(/\p{M}/gu,'');
const months = 'janvier fevrier mars avril mai juin juillet aout septembre octobre novembre decembre'.split(' ');

export function extract(html) {
  const root = parse(html);
  const paragraphs = root.querySelectorAll('p').map(p => clean(p.text));
  const dates = paragraphs.map(p => fold(p).match(/^(?:[a-z]+ )?(\d{1,2}) ([a-z]+) (20\d\d)$/)).filter(Boolean);
  if (dates.length !== 1) throw Error('Date ambiguë');
  const [, d, m, y] = dates[0];
  const date = [y, String(months.indexOf(m)+1).padStart(2,'0'), d.padStart(2,'0')].join('-');
  if (day(new Date(date+'T12:00Z')) !== date) throw Error('Date invalide');
  const damage = paragraphs.find(p => /^dernier damage\s*:/i.test(p))?.slice(0,160);
  const note = damage && paragraphs.slice(paragraphs.indexOf(damage)+1).find(Boolean);
  const message = note && !/^(Depuis le|La SPLDG|Carte magn)/i.test(note) && note.length <= 400 ? note : '';
  const rows = root.querySelectorAll('tr').map(r => r.querySelectorAll('th,td').map(c => fold(c.text)));
  const trails = seedTrails();
  const open = [];
  for (const [kind, title] of [['ski','pistes de ski'],['raquette','itineraires raquette']]) {
    const headers = rows.filter(r => r[0] === title);
    const header = headers[0];
    if (headers.length !== 1 || (kind === 'ski' ? header.slice(1).join('|') !== 'ouvert|ferme' : header[1] !== 'etat des itineraires')) throw Error('Colonnes inconnues');
    const start = rows.indexOf(header);
    for (const t of trails.filter(t => t.kind === kind)) {
      const row = rows[start+t.num];
      if (row?.[0] !== fold(t.num+' '+t.name) || row.length !== header.length) throw Error('Itinéraire inattendu');
      const confirmed = kind === 'ski' ? row[1] === 'x' && !row[2] : /^ouverte?$/.test(row[1]);
      if (confirmed) open.push(t.id);
    }
  }
  function measure(label,min,max) {
    const value = rows.find(([name]) => name?.startsWith(label))?.[1]?.replace(',','.');
    if (!value || !/^-?\d+(\.\d+)?$/.test(value)) return null;
    return +value >= min && +value <= max ? +value : null;
  }
  const risk = measure('risque avalanche',1,5);
  return {date, open, damage, message, values:{
    snowFoyer: measure('hauteur de neige au foyer',0,1000),
    snowRefuge: measure('hauteur de neige au refuge',0,1500),
    airTemp: measure("temperature de l'air",-60,60),
    snowTemp: measure('temperature de la neige',-60,30),
    humidity: measure("humidite de l'air",0,100),
    avalancheRisk: Number.isInteger(risk) ? risk : null,
    snowStates: Object.keys(SNOW_STATES).filter(k => rows.some(([name,v]) => name === fold(SNOW_STATES[k]) && v === 'x'))
  }};
}

let pending;
async function sync() {
  const now = Date.now();
  const cache = await db.get(key);
  // Même créneau pour le premier visiteur et le réveil GitHub Actions.
  const slot = Math.floor(now/interval);
  if (cache && (cache.error ? now-cache.checked < 600000 : cache.slot === slot)) return cache;
  let next;
  try {
    const response = await fetch(source, {signal: AbortSignal.timeout(4500), redirect:'error'});
    if (!response.ok) throw Error('HTTP '+response.status);
    const report = extract(await response.text());
    if (report.date > day(now)) throw Error('Bulletin futur');
    // L’heure du premier constat ne prouve pas une modification.
    const changed = cache?.report && JSON.stringify(cache.report) !== JSON.stringify(report)
      ? now : cache?.changed ?? null;
    next = {slot, checked:now, report, changed};
  } catch (e) {
    console.warn('Bulletin indisponible', e.message);
    next = {slot, checked:now, error:true, report:cache?.report, changed:cache?.changed ?? null};
  }
  await db.set(key,next);
  return next;
}

export function project({report,checked,error,changed}, now=Date.now()) {
  const current = !error && report?.date === day(now);
  const ids = current ? report.open : [];
  return {
    bulletin:{source, date:report?.date, checked, changed:changed ?? null, nextCheck:error ? checked+600000 : (Math.floor(checked/interval)+1)*interval, current, error:!!error, damage:current ? report.damage : null},
    conditions:{...seedConditions(), ...(current ? report.values : {}),
      season:ids.length ? 'open' : 'waiting', message:current ? report.message : ''},
    trails:seedTrails().map(t => ({...t,status:ids.includes(t.id) ? 'open' : 'unknown'}))
  };
}

export async function bulletin() {
  pending ??= sync().finally(() => { pending = null; });
  return project(await pending);
}

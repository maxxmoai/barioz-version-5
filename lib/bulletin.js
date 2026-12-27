import { parse } from 'node-html-parser';
import { seedConditions, seedTrails, SNOW_STATES } from './seed.js';
import * as db from './store.js';

export const source = 'https://espacenordiquedubarioz.fr/enneigement';
const key = 'bulletin:v2';
const interval = 30 * 60_000;
const day = (d) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(d);
const clean = (s) => s.trim().replace(/\s+/g, ' ');
const fold = (s) => clean(s).toLowerCase().replaceAll('œ', 'oe').normalize('NFD').replace(/\p{M}/gu, '');
const months = 'janvier fevrier mars avril mai juin juillet aout septembre octobre novembre decembre'.split(
  ' ',
);

export function extract(html) {
  const root = parse(html);
  const paragraphs = root.querySelectorAll('p').map((p) => clean(p.text));
  const dates = paragraphs
    .map((p) => fold(p).match(/^(?:[a-z]+ )?(\d{1,2}) ([a-z]+) (20\d\d)$/))
    .filter(Boolean);
  if (dates.length !== 1) throw Error('Date ambiguë');
  const [, d, m, y] = dates[0];
  const date = [y, String(months.indexOf(m) + 1).padStart(2, '0'), d.padStart(2, '0')].join('-');
  if (day(new Date(date + 'T12:00Z')) !== date) throw Error('Date invalide');
  const damage = paragraphs.find((p) => /^dernier damage\s*:/i.test(p))?.slice(0, 160);
  const notes = [];
  if (damage) for (const note of paragraphs.slice(paragraphs.indexOf(damage) + 1)) {
    if (!note) continue;
    if (/^(Depuis le|La SPLDG|Carte magn|Hauteur de neige|Participez|Ces itinéraires|accueil au|plan des pistes)/i.test(note)) break;
    if (notes.length < 3 && note.length <= 400) notes.push(note);
  }
  const rows = root.querySelectorAll('tr').map((r) => r.querySelectorAll('th,td').map((c) => fold(c.text)));
  const trails = seedTrails();
  const open = [],
    closed = [];
  // Un texte de fermeture ne vaut que pour la pratique et la date visées.
  let shutdown=false;
  const uncertain=new Set(), restricted=new Set();
  for(const raw of paragraphs) {
    const t=fold(raw);
    if (!/\b(ferme(?:e|es|s)?|fermeture|interdit(?:e|es|s)?|non securise(?:e|es|s)?|inaccessible(?:s)?)\b/.test(t)) continue;
    if (!/\b(domaine|ski|pistes?|raquettes?|itineraires?)\b/.test(t)) continue;
    if (!notes.includes(raw)) notes.push(raw.slice(0,400));
    if (/^(?:attention[ !:.-]*)?(?:domaine (?:nordique )?ferme|fermeture (?:exceptionnelle |totale )?du domaine) demain[.! ]*$/.test(t)) continue;
    const domain=/^(?:attention[ !:.-]*)?(?:fermeture (?:exceptionnelle |totale )?du domaine|domaine (?:nordique )?(?:exceptionnellement )?ferme)(?: aujourd'hui)?[ .!]*$/.test(t);
    if(domain){shutdown=true;continue;}
    const kinds=/raquette/.test(t)&&!/ski|domaine/.test(t)?['raquette']:/ski|pistes/.test(t)&&!/raquette|domaine/.test(t)?['ski']:['ski','raquette'];
    const explicit=/^(?:toutes les |les )?(?:pistes de ski|itineraires raquettes?) (?:sont )?ferme(?:e)?s(?: aujourd'hui)?[ .!]*$/.test(t);
    for(const k of kinds) (explicit?restricted:uncertain).add(k);
  }
  const message=notes.join(' · ').slice(0,1200);
  for (const [kind, title] of [
    ['ski', 'pistes de ski'],
    ['raquette', 'itineraires raquette'],
  ]) {
    const headers = rows.filter((r) => r[0] === title);
    const header = headers[0];
    if (
      headers.length !== 1 ||
      (kind === 'ski' ? header.slice(1).join('|') !== 'ouvert|ferme' : header[1] !== 'etat des itineraires')
    )
      throw Error('Colonnes inconnues');
    const start = rows.indexOf(header);
    for (const t of trails.filter((t) => t.kind === kind)) {
      const row = rows[start + t.num];
      if (row?.[0] !== fold(t.num + ' ' + t.name) || row.length !== header.length)
        throw Error('Itinéraire inattendu');
      const confirmed = kind === 'ski' ? row[1] === 'x' && !row[2] : /^ouverte?$/.test(row[1]);
      const shut = kind === 'ski' ? row[2] === 'x' && !row[1] : /^fermee?$/.test(row[1]);
      if (shut || shutdown || restricted.has(kind)) closed.push(t.id);
      else if (confirmed && !uncertain.has(kind)) open.push(t.id);
    }
  }
  function measure(label, min, max) {
    const value = rows.find(([name]) => name?.startsWith(label))?.[1]?.replace(',', '.');
    if (!value || !/^-?\d+(\.\d+)?$/.test(value)) return null;
    return +value >= min && +value <= max ? +value : null;
  }
  const risk = measure('risque avalanche', 1, 5);
  return {
    date,
    open,
    closed,
    shutdown,
    uncertain: [...uncertain],
    damage,
    message,
    values: {
      snowFoyer: measure('hauteur de neige au foyer', 0, 1000),
      snowRefuge: measure('hauteur de neige au refuge', 0, 1500),
      airTemp: measure("temperature de l'air", -60, 60),
      snowTemp: measure('temperature de la neige', -60, 30),
      humidity: measure("humidite de l'air", 0, 100),
      avalancheRisk: Number.isInteger(risk) ? risk : null,
      snowStates: Object.keys(SNOW_STATES).filter((k) =>
        rows.some(([name, v]) => name === fold(SNOW_STATES[k]) && v === 'x'),
      ),
    },
  };
}

// Seule l'annonce vérifiée peut remplacer le numéro habituel. Aucun numéro arbitraire importé.
export function temporaryLine(html) {
  const text = clean(parse(html).text);
  return /tél provisoire[^:]{0,90}:\s*04 76 08 75 00/i.test(text);
}

async function checkLine() {
  try {
    const result = await fetch('https://espacenordiquedubarioz.fr/', {
      signal: AbortSignal.timeout(3000),
      redirect: 'error',
    });
    if (result.ok) {
      const html=await result.text();
      if(temporaryLine(html))return true;
      if(/provisoire/i.test(html)||!/(foyer|barioz)/i.test(html))return null;
      return /04[ .-]?76[ .-]?71[ .-]?06[ .-]?47/.test(clean(parse(html).text)) ? false : null;
    }
  } catch {
    /* conserve le dernier constat si la page ne répond pas */
  }
  return undefined;
}

let pending;
async function sync() {
  const now = Date.now();
  const cache = await db.get(key);
  // Même créneau pour le premier visiteur et le réveil GitHub Actions.
  const slot = Math.floor(now / interval);
  if (
    cache &&
    (cache.error
      ? now - cache.checked < 600000
      : cache.slot === slot && cache.report?.closed && cache.temporary !== undefined)
  )
    return cache;
  const line = checkLine();
  let next;
  try {
    const response = await fetch(source, { signal: AbortSignal.timeout(4500), redirect: 'error' });
    if (!response.ok) throw Error('HTTP ' + response.status);
    const report = extract(await response.text());
    if (report.date > day(now)) throw Error('Bulletin futur');
    // L’heure du premier constat ne prouve pas une modification.
    const changed =
      cache?.report?.closed && JSON.stringify(cache.report) !== JSON.stringify(report)
        ? now
        : (cache?.changed ?? null);
    const previous = cache?.report;
    const reopened =
      previous?.date === report.date && previous.closed
        ? report.open.filter((id) => previous.closed.includes(id))
        : [];
    next = { slot, checked: now, report, changed, reopened: changed === now ? reopened : cache?.reopened };
  } catch (e) {
    console.warn('Bulletin indisponible', e.message);
    next = { slot, checked: now, error: true, report: cache?.report, changed: cache?.changed ?? null };
  }
  const phone = await line;
  next.lineAt = phone===undefined ? cache?.lineAt : now;
  next.temporary = phone===undefined ? (now-next.lineAt<3600000 ? cache?.temporary : null) : phone;
  next.lastSuccess = next.error ? cache?.lastSuccess ?? null : now;
  return db.transaction(async()=>{
    const latest=await db.get(key);
    if(latest?.checked>next.checked)return latest;
    await db.set(key,next);
    return next;
  });
}

export function project({ report, checked, error, changed, reopened, temporary, lastSuccess, lineAt }, now = Date.now()) {
  const current = !error && now - checked < interval && report?.date === day(now);
  const ids = current ? report.open : [];
  return {
    bulletin: {
      source,
      temporary,
      shutdown: !!report?.shutdown && report.date===day(now),
      lastSuccess, lineAt, uncertain: current ? report.uncertain : [],
      reopened: current ? reopened : [],
      date: report?.date,
      checked,
      changed: changed ?? null,
      nextCheck: error ? checked + 600000 : (Math.floor(checked / interval) + 1) * interval,
      current,
      error: !!error,
      damage: current ? report.damage : null,
    },
    conditions: {
      ...seedConditions(),
      ...(current ? report.values : {}),
      season: current && report.shutdown ? 'closed' : ids.length ? 'open' : 'waiting',
      message: report?.date===day(now) ? report.message : '',
      messageLevel: /attention|fermé|fermée|fermeture|danger|interdit/i.test(report?.message||'') ? 'alert' : 'info',
    },
    trails: seedTrails().map((t) => ({
      ...t,
      status: ids.includes(t.id) ? 'open' : current && report.closed?.includes(t.id) ? 'closed' : 'unknown',
    })),
  };
}

export async function bulletin() {
  pending ??= sync().finally(() => {
    pending = null;
  });
  return project(await pending);
}

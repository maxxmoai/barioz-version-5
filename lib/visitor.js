// Ces valeurs sont proposées au premier lancement. Le serveur valide les modifications.
import { seedTrails } from './seed.js';
const groups = [];
function group(section, title, fields) {
  groups.push({
    section,
    title,
    fields: fields.map(([key, label, value, type = 'text', limit = 130, optional = false]) => ({
      key,
      label,
      value,
      type,
      limit,
      optional,
    })),
  });
}
group('Informations pratiques', 'Accès aux pistes', [
  ['opening', 'Début du ski', '09:00', 'time'],
  ['closing', 'Fin du ski', '17:00', 'time'],
  ['baseAltitude', 'Altitude du foyer (m)', 1450, 'integer', 5000],
  ['hutAltitude', 'Altitude du refuge (m)', 1700, 'integer', 5000],
  ['email', 'Courriel du foyer', 'domaine.barioz@gmail.com', 'email'],
  ['parking', 'Stationnement', 'Parking gratuit devant le foyer.'],
  ['school', 'Accueil des scolaires', 'Dès le cycle 3, à la journée ou à la demi-journée.'],
]);
group('Informations pratiques', 'Refuge et soirées', [
  ['beds', 'Places en dortoir', 23, 'integer', 1000],
  ['eveningStart', 'Départ du foyer', '19:00', 'time'],
  ['eveningEnd', 'Retour depuis le refuge', '01:00', 'time'],
  ['eveningRise', 'Dénivelé de la soirée (m)', 300, 'integer', 5000],
  ['hutRules', 'Chiens', 'Chiens en laisse sur le parcours et interdits dans le refuge.'],
]);
group('Informations pratiques', 'Saison et calculateur', [
  ['seasonName', 'Saison tarifaire', '2026–2027'],
  ['priceDay', 'Tarifs du foyer vérifiés le', '2026-12-26', 'date'],
  ['hutDay', 'Tarifs du refuge vérifiés le', '2026-12-26', 'date'],
  ['musicDay', 'Soirées vérifiées le', '2026-12-26', 'date'],
  ['adult', 'Adulte', 'Adulte 17–70 ans'],
  ['junior', 'Junior', 'Junior 6–16 ans'],
  ['student', 'Étudiant', 'Étudiant 17–70 ans'],
  ['reduced', 'Réduction senior', '71–75 ans'],
  ['senior', 'Senior', '76 ans et plus'],
  ['support', 'Support des forfaits', 'Carte magnétique obligatoire, hors estimation.'],
]);
const paths = {
  s1: [8, 1, 527, 565, 'Aller-retour au refuge du Crêt du Poulet.'],
  s2: [6, 1, 693, 446, 'Aller-retour à l’est du foyer.'],
  s3: [2.5, 1, 636, 481, 'Aller-retour près de l’atelier pédagogique.'],
  s4: [5.5, 1, 513, 425, 'Petite boucle de Belle Aiguette.'],
  s5: [4.5, 0, 464, 450, 'La piste verte au départ du foyer.'],
  s6: [1, 0, 290, 498, 'Une boucle courte au niveau du refuge.'],
  s7: [2, 1, 222, 584, 'Une boucle autour du secteur du Crêt.'],
  s8: [1, 0, 222, 569, 'Boucle sur le plateau du Crêt.'],
  s9: [3, 1, 166, 444, 'Dans le secteur du Prayet, côté Levant.'],
  s10: [7, 2, 94, 477, 'Boucle rouge du secteur de la Grande Teppe.'],
  s11: [9, 2, 187, 367, 'La plus longue piste rouge du plan.'],
  s12: [2.5, 1, 262, 434, 'Dans la direction du Crêt Luisard.'],
  s13: [6, 3, 323, 291, 'La piste noire des crêtes, en altitude.'],
  r1: [5, 1, 376, 369, 'Boucle du foyer au refuge.', 380, '3 h'],
  r2: [1.7, 1, 524, 439, 'Par le secteur de Belle Aiguette.', 130, '1 h 15'],
  r3: [1.4, 0, 665, 445, 'Courte boucle en forêt au départ du foyer.', 75, '50 min'],
  r4: [1.6, 1, 186, 440, 'Du refuge à la clairière du Levant.', 115, '1 h 15'],
  r5: [1.1, 0, 301, 560, 'Petit circuit vers le belvédère.', 75, '50 min'],
};

for (const t of seedTrails()) {
  const [km, level, x, y, description, rise = '', time = ''] = paths[t.id];
  const start = t.num <= (t.kind === 'ski' ? 5 : 3) ? 'Foyer' : 'Refuge';
  const key = t.id + '_';
  group(t.kind === 'ski' ? 'Ski de fond' : 'Raquettes', t.num + ' · ' + t.name, [
    [key + 'km', 'Distance (km)', km, 'number', 250],
    [key + 'level', 'Difficulté', String(level), 'level'],
    [key + 'start', 'Départ', start, 'start'],
    [key + 'rise', 'Dénivelé (m)', rise, 'integer', 5000, true],
    [key + 'time', 'Durée indicative', time, 'text', 30, true],
    [key + 'description', 'Description', description, 'text', 220, true],
    [key + 'x', 'Repère horizontal (0 à 800)', x, 'coordinate', 800],
    [key + 'y', 'Repère vertical (0 à 714)', y, 'coordinate', 714],
  ]);
}
const trips = [
  ['Grenoble', '45 min', '41,9', 'A41 · D30 · Theys'],
  ['Chambéry', '45 min', '50,9', 'A43 · A41 · Goncelin'],
  ['Albertville', '55 min', '75,2', 'A430 · A41 · Goncelin'],
  ['Annecy', '1 h 20', '100,2', 'Chambéry · A41 · Goncelin'],
  ['Pontcharra', '35 min', '24,4', 'D523 · D78 · D280i'],
  ['Allevard', '25 min', '17,3', 'D525 · D280'],
  ['Goncelin', '20 min', '18,6', 'D29 · D30 · D280'],
  ['Theys', '15 min', '11,6', 'D280'],
];
trips.forEach(([town, time, km, via], i) => {
  const prefix = 'drive_' + i + '_';
  group('Trajets en voiture', town, [
    [prefix + 'km', 'Distance (km)', Number(km.replace(',', '.')), 'number', 2000],
    [prefix + 'time', 'Temps de trajet', time],
    [prefix + 'via', 'Via', via],
  ]);
});
export const editorGroups = groups;
export const fields = groups.flatMap((g) => g.fields);
export const defaults = Object.fromEntries(fields.map((f) => [f.key, f.value]));
export function validateFacts(old, patch, bad) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw bad('Données invalides');
  const facts = { ...defaults, ...old };
  for (const { key, label, type, limit, optional } of fields) {
    if (!Object.hasOwn(patch, key)) continue;
    const raw = patch[key];
    if (typeof raw !== 'string' && typeof raw !== 'number') throw bad(label + ' invalide');
    const v = String(raw).trim();
    if (!v && optional) {
      facts[key] = '';
      continue;
    }
    if (!v || (v.length > limit && !['integer', 'coordinate', 'number'].includes(type)))
      throw bad(label + ' invalide');
    if (['integer', 'coordinate', 'number'].includes(type)) {
      const n = Number(v.replace(',', '.'));
      if (
        !/^\d+(?:[.,]\d{1,2})?$/.test(v) ||
        n > limit ||
        n < (type === 'coordinate' || optional ? 0 : 0.01) ||
        (type !== 'number' && !Number.isInteger(n))
      )
        throw bad(label + ' invalide');
      facts[key] = n;
      continue;
    }
    if (
      (type === 'level' && !/^[0-3]$/.test(v)) ||
      (type === 'start' && !['Foyer', 'Refuge'].includes(v)) ||
      (type === 'date' &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(v) ||
          !Number.isFinite(Date.parse(v)) ||
          new Date(v).toISOString().slice(0, 10) !== v)) ||
      (type === 'time' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) ||
      (type === 'email' && !/^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]+$/.test(v))
    )
      throw bad(label + ' invalide');
    facts[key] = v;
  }
  if (facts.opening >= facts.closing) throw bad('La fermeture doit suivre l’ouverture du ski.');
  return facts;
}

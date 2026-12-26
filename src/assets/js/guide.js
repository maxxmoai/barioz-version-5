// Les outils de préparation utilisent les mêmes données que les tableaux affichés.
function element(tag, text, attrs = {}) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

const money = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
function cents(tables, id, label, column) {
  const table = tables.find((t) => t.id === id);
  const position = table?.columns.indexOf(column);
  const matches = table?.rows.filter((row) => label.test(row[0]));
  if (!position || position < 1 || matches.length !== 1) return null;
  const raw = String(matches[0][position]).trim().replace(',', '.');
  return /^\d+(\.\d{1,2})?$/.test(raw) ? Math.round(Number(raw) * 100) : null;
}

function dailyBudget(root, tables) {
  const title = element('h2', 'Calculer ma sortie');
  const list = element('div', null, { class: 'party' });
  const add = element('button', '+ Ajouter une personne', { type: 'button' });
  const result = element('output', null, { 'aria-live': 'polite', 'aria-atomic': 'true' });
  const form = element('div', null, { class: 'estimate' });
  form.append(
    title,
    list,
    add,
    element('p', 'Forfait à la journée, hors support magnétique et offres groupe.'),
  );
  const lines = element('details', null, { class: 'cost-lines' });
  const recap = element('div', null, { class: 'cost-recap' });
  recap.append(result, lines, element('a', 'Accès au parking →', { href: '/acces' }));
  root.append(form, recap);
  const rows = new Set();
  let seq = 0;
  function append() {
    const n = ++seq;
    const group = element('fieldset', null, { class: 'choices' });
    const legend = element('legend');
    group.append(legend);
    function select(name, id, options) {
      const label = element('label', name);
      const input = element('select', null, { id: n === 1 ? id : id + n });
      for (const [key, text] of Object.entries(options))
        input.append(element('option', text, { value: key }));
      label.append(input);
      group.append(label);
      return input;
    }
    const activity = select('Activité', 'activity', {
      classique: 'Ski classique (alternatif)',
      skating: 'Skating',
      raquettes: 'Raquettes adulte',
    });
    const age = select('Tarif', 'profile', {
      adult: 'Adulte 17–70 ans',
      junior: 'Junior 6–16 ans',
      student: 'Étudiant 17–70 ans',
      reduced: '71–75 ans',
      senior: '76 ans et plus',
    });
    const quantity = select(
      'Nombre',
      'quantity',
      Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i + 1, String(i + 1)])),
    );
    function toggle(id, name) {
      const label = element('label', null, { class: 'rental' });
      const box = element('input', null, { type: 'checkbox', id: n === 1 ? id : id + n });
      box.checked = true;
      label.append(box, name);
      group.append(label);
      return box;
    }
    const pass = toggle('pass', 'Accès pistes');
    const rental = toggle('rental', 'Location');
    const duration = select('Location du matériel', 'duration', { day: 'Journée', half: '½ journée' });
    const remove = element('button', 'Retirer', { type: 'button' });
    const row = { group, legend, remove, activity, age, quantity, pass, rental, duration };
    remove.onclick = () => {
      rows.delete(row);
      group.remove();
      update();
      add.focus();
    };
    group.append(remove);
    rows.add(row);
    list.append(group);
    update();
    if (n > 1) activity.focus();
  }
  function update() {
    const expanded = lines.open;
    lines.replaceChildren(element('summary', 'Détail par groupe'));
    lines.open = expanded;
    let entries = 0,
      gear = 0,
      total = 0,
      index = 0,
      missing = false;
    for (const { legend, remove, activity, age, quantity, pass, rental, duration } of rows) {
      const count = Number(quantity.value);
      total += count;
      legend.textContent = 'Choix ' + ++index;
      legend.hidden = remove.hidden = rows.size === 1;
      remove.setAttribute('aria-label', 'Retirer le choix ' + index);
      const walk = activity.value === 'raquettes';
      age.parentElement.hidden = walk;
      duration.parentElement.hidden = !rental.checked;
      const profile = age.value;
      const label = {
        adult: /^Adultes /,
        junior: /^Juniors /,
        student: /^Tarif réduit /,
        reduced: /^Tarif réduit /,
        senior: /^Seniors /,
      }[profile];
      const entry = !pass.checked
        ? 0
        : walk
          ? cents(tables, 'raquettes', /^Ticket raquettes$/i, 'Tarif')
          : cents(tables, 'forfaits', label, '1 jour');
      const discounted = ['junior', 'reduced', 'senior'].includes(profile);
      const equipment = walk
        ? /^Raquettes .*· Adulte$/i
        : activity.value === 'skating'
          ? discounted
            ? /^Skating .*· Junior 6-16 ans \/ Senior 71\+$/i
            : /^Skating · Adulte 17-70 ans$/i
          : discounted
            ? /^Alternatif .*· Junior 6-16 ans \/ Senior 71\+$/i
            : /^Alternatif · Adulte 17-70 ans$/i;
      const price = rental.checked
        ? cents(tables, 'location', equipment, duration.value === 'half' ? '½ journée' : 'Journée')
        : 0;
      if (entry == null || price == null) missing = true;
      else {
        entries += entry * count;
        gear += price * count;
        lines.append(
          element(
            'p',
            count +
              ' × ' +
              activity.selectedOptions[0].textContent +
              (walk ? '' : ' · ' + age.selectedOptions[0].textContent) +
              (rental.checked ? ' + location' : '') +
              ' — ' +
              money.format((count * (entry + price)) / 100),
          ),
        );
      }
    }
    lines.hidden = missing;
    if (missing) {
      result.textContent = 'Tarif à vérifier auprès du foyer.';
      return;
    }
    result.replaceChildren(
      'Estimation · ' + total + (total > 1 ? ' personnes' : ' personne'),
      element('strong', money.format((entries + gear) / 100)),
      ' · Accès ' + money.format(entries / 100),
      element('br'),
      '  Location ' + money.format(gear / 100),
    );
  }
  list.addEventListener('change', update);
  add.onclick = append;
  append();
}

function filters(root, labels, apply) {
  const group = element('div', null, { class: 'jump', role: 'group', 'aria-label': 'Filtres' });
  const count = element('p', null, { role: 'status', class: 'muted' });
  function select(key) {
    for (const button of group.children) button.setAttribute('aria-pressed', String(button.value === key));
    count.textContent = apply(key);
  }
  for (const [value, text] of Object.entries(labels)) {
    const button = element('button', text, { class: 'chip-btn', type: 'button', value });
    button.addEventListener('click', () => select(value));
    group.append(button);
  }
  root.append(group, count);
  select('all');
}

// Plan panoramique 2600 × 2321 et tableau du plan raquettes.
// Repères sur l’illustration 800 × 714, jamais des coordonnées GPS.
const routes = {
  s1: [8, 1, 527, 565, 'Aller-retour au refuge du Crêt du Poulet.'],
  s2: [6, 1, 693, 446, 'Aller-retour à l’est du foyer.'],
  s3: [2.5, 1, 636, 481, 'Aller-retour près de l’atelier pédagogique.'],
  s4: [5.5, 1, 513, 425, 'Petite boucle de Belle Aiguette.'],
  s5: [4.5, 0, 464, 450, 'La piste verte au départ du foyer.'],
  s6: [1, 0, 290, 498, 'Une boucle courte au niveau du refuge.'],
  s7: [2, 1, 222, 584, 'Une boucle autour du secteur du Crêt.'],
  s8: [1, 0, 222, 569, 'Un kilomètre sur le plateau du Crêt.'],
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
const readLocal = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem('bz-' + key)) ?? fallback;
  } catch {
    return fallback;
  }
};
function saveLocal(key, value) {
  try {
    localStorage.setItem('bz-' + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
function routePicker(root, trails) {
  const saved = new Set(readLocal('stars', []));
  const map = document.querySelector('.plan__zoom');
  const marker = element('span', '', { class: 'locator', 'aria-hidden': 'true', hidden: '' });
  const mapInfo = element('p', '', { class: 'map-info', role: 'status' });
  if (map && map.querySelector('img')?.src.includes('/assets/img/photos/plan-pistes.')) {
    map.append(marker);
    map.after(mapInfo);
  }
  const params = new URLSearchParams(location.search);
  const group = element('div', null, { class: 'selectors' });
  const counter = element('p', null, { role: 'status' });
  const levels = ['Verte · débutant', 'Bleue · intermédiaire', 'Rouge · difficile', 'Noire · très difficile'];
  function field(label, options, key) {
    const el = element('label', label);
    const select = element('select', null, { name: key });
    options.forEach((v, i) => select.append(element('option', v, { value: String(i) })));
    if (params.has(key) && options[Number(params.get(key))]) select.value = params.get(key);
    el.append(select);
    group.append(el);
    return select;
  }
  const activity = field('Pratique', ['Toutes', 'Ski classique', 'Skating', 'Raquettes'], 'sport');
  const level = field(
    'Niveau',
    ['Tous', 'Vert · découverte', 'Bleu · intermédiaire', 'Rouge · difficile', 'Noir · expert'],
    'level',
  );
  const length = field(
    'Distance',
    ['Toutes', 'Moins de 3 km', '3 à 5 km', 'Plus de 5 à 10 km', 'Plus de 10 km'],
    'km',
  );
  const state = field('Bulletin', ['Tous les états', 'Ouvert', 'Fermé', 'Non renseigné'], 'state');
  const favorite = element('button', '★ Mes favoris', {
    type: 'button',
    class: 'chip-btn',
    'aria-pressed': 'false',
  });
  const onlySaved = () => favorite.getAttribute('aria-pressed') === 'true';
  favorite.onclick = () => {
    favorite.setAttribute('aria-pressed', String(!onlySaved()));
    apply();
  };
  const quick = element('div', null, { class: 'jump' });
  const choices = { all: 'Tout', ski: 'Ski de fond', raq: 'Raquettes', open: 'Ouvertures du jour' };
  let preset = '';
  for (const [key, text] of Object.entries(choices)) {
    const btn = element('button', text, { class: 'chip-btn', type: 'button', value: key });
    btn.onclick = () => {
      for (const select of group.querySelectorAll('select')) select.selectedIndex = 0;
      favorite.setAttribute('aria-pressed', 'false');
      if (key === 'raq') activity.selectedIndex = 3;
      if (key === 'open') state.selectedIndex = 1;
      preset = key;
      apply();
    };
    quick.append(btn);
  }
  quick.append(favorite);
  root.append(quick, group, counter);
  group.onchange = (e) => {
    if (e.target === activity || preset !== 'ski') preset = '';
    apply();
  };
  function apply() {
    let n = 0;
    for (const btn of quick.querySelectorAll('[value]'))
      btn.setAttribute('aria-pressed', String(preset === btn.value));
    for (const row of document.querySelectorAll('.trail')) {
      const id = row.dataset.id;
      const [km, difficulty] = routes[id] || [];
      const ski = id.startsWith('s');
      const trip=row.querySelector('.path-info a');
      if(trip && ski) trip.href='/foyer?route='+id+'&sport='+(activity.selectedIndex===2?'skating':'classique')+'#budget';
      const dist = km < 3 ? 1 : km <= 5 ? 2 : km <= 10 ? 3 : 4;
      const filterStatus = ['', 'open', 'closed', 'unknown'][state.selectedIndex];
      row.hidden =
        (onlySaved() && !saved.has(id)) ||
        (preset === 'ski' && !ski) ||
        (activity.selectedIndex > 0 && (activity.selectedIndex === 3) === ski) ||
        (level.selectedIndex > 0 && level.selectedIndex !== difficulty + 1) ||
        (length.selectedIndex > 0 && length.selectedIndex !== dist) ||
        (!!filterStatus && !row.classList.contains(filterStatus));
      if (!row.hidden) n++;
    }
    for (const list of document.querySelectorAll('.trail-list'))
      list.closest('.panel').hidden = !list.querySelector('.trail:not([hidden])');
    counter.textContent = n ? n + ' parcours' : 'Aucun parcours pour ces critères. Essayez « Tout ».';
  }
  for (const row of document.querySelectorAll('.trail')) {
    const id = row.dataset.id,
      t = trails.find((t) => t.id === id);
    if (!routes[id] || !t) continue;
    const [km, d, x, y, description, rise, time] = routes[id];
    const ski = t.kind === 'ski';
    const start = t.num <= (ski ? 5 : 3) ? 'Foyer' : 'Refuge';
    const detail = element('details');
    const summary = element('summary');
    const name = row.querySelector('.trail__name');
    const grade = ski ? levels[d] : d ? 'Bleu · moyen' : 'Vert · facile';
    name.append(
      element('span', grade + ' · ' + String(km).replace('.', ',') + ' km', { class: 'trail__sub' }),
    );
    summary.append(...row.children);
    const info = element('div', null, { class: 'path-info' });
    info.append(
      element('p', description),
      element(
        'p',
        'Départ · ' + start + ' — ' + (ski ? 'Ski classique et skating selon le damage' : 'Raquettes'),
      ),
    );
    info.append(
      element('p', rise ? 'Dénivelé · ' + rise + ' m — ' + time : 'Durée et dénivelé à confirmer au foyer.'),
    );
    if (start === 'Refuge')
      info.append(element('small', 'La montée depuis le foyer s’ajoute à cette distance.'));
    const actions = element('div', null, { class: 'jump' });
    const star = element('button', '', { type: 'button', class: 'chip-btn' });
    function label() {
      star.textContent = saved.has(id) ? '★ Favori' : '☆ Ajouter aux favoris';
      star.setAttribute('aria-pressed', String(saved.has(id)));
    }
    star.onclick = () => {
      if (saved.has(id)) saved.delete(id);
      else saved.add(id);
      label();
      apply();
      if (!saveLocal('stars', [...saved])) counter.textContent = 'Favoris temporaires sur ce navigateur.';
    };
    label();
    if (marker.isConnected) {
      const locate = element('button', 'Sur le plan', { type: 'button', class: 'chip-btn' });
      locate.onclick = () => {
        marker.hidden = false;
        marker.style.left = x / 8 + '%';
        marker.style.top = y / 7.14 + '%';
        marker.textContent = t.num;
        mapInfo.textContent =
          (ski ? 'Ski' : 'Raquettes') + ' n° ' + t.num + ' · ' + t.name + ' — repère indicatif';
        map.focus({ preventScroll: true });
        map.scrollIntoView({ block: 'center' });
      };
      actions.append(locate);
    }
    actions.append(
      star,
      element('a', 'Préparer ma sortie →', {
        href:
          '/foyer?route=' +
          id +
          '&sport=' +
          (ski ? (activity.selectedIndex === 2 ? 'skating' : 'classique') : 'raquettes') +
          '#budget',
      }),
    );
    info.append(actions);
    detail.append(summary, info);
    row.append(detail);
  }
  apply();
}

document.addEventListener(
  'guide:ready',
  ({ detail: { tarifs, settings, trails: allTrails, bulletin, staleAt } }) => {
    const budget = document.querySelector('[data-budget]');
    if (budget) {
      dailyBudget(budget, tarifs.tables);
      const params = new URLSearchParams(location.search);
      const route = allTrails.find((t) => t.id === params.get('route'));
      if (route) {
        const select = budget.querySelector('#activity');
        select.value =
          route.kind === 'raquette'
            ? 'raquettes'
            : params.get('sport') === 'skating'
              ? 'skating'
              : 'classique';
        select.dispatchEvent(new Event('change', { bubbles: true }));
        budget
          .querySelector('.estimate')
          .prepend(element('p', route.name + ' · voir le bulletin avant de partir'));
      }
    }
    watchReport(bulletin, staleAt, allTrails);
    const events = document.querySelector('[data-event-filter]');
    if (events) {
      const cards = [...document.querySelectorAll('.event')];
      const labels = { all: 'Tout', sport: 'Sport', stage: 'Stages', soiree: 'Soirées', autre: 'Autres' };
      for (const key of Object.keys(labels))
        if (key !== 'all' && !cards.some((c) => c.classList.contains('event--' + key))) delete labels[key];
      if (cards.length)
        filters(events, labels, (key) => {
          for (const card of cards) card.hidden = key !== 'all' && !card.classList.contains('event--' + key);
          const n = cards.filter((c) => !c.hidden).length;
          return n + ' rendez-vous';
        });
    }
    const trails = document.querySelector('[data-trail-filter]');
    if (trails) routePicker(trails, allTrails);
    const directions = document.querySelector('[data-directions]');
    if (
      directions &&
      settings.lat &&
      settings.lng &&
      [settings.lat, settings.lng].every((v) => Number.isFinite(Number(v)))
    ) {
      const { lat, lng } = settings;
      const origin = document.querySelector('#origin');
      const cities = [...document.querySelectorAll('[data-city]')];
      const trip = document.querySelector('.trip');
      const route = document.querySelector('#active-road');
      const sameFoyer = Number(lat) === 45.3251063 && Number(lng) === 6.0474712;
      const chooseCity = () => {
        const url = new URL('https://www.google.com/maps/dir/');
        url.searchParams.set('api', '1');
        url.searchParams.set('destination', lat + ',' + lng);
        url.searchParams.set('travelmode', 'driving');
        if (origin.value) url.searchParams.set('origin', origin.value + ', France');
        directions.href = url.href;
        for (const city of cities) {
          const selected = city.dataset.city === origin.value;
          city.classList.toggle('selected', selected);
          city.setAttribute('aria-pressed', String(selected));
        }
        const town = cities.find((c) => c.dataset.city === origin.value);
        if (!town || !sameFoyer) {
          route.removeAttribute('d');
          trip.textContent = 'Ouvrez Google Maps pour calculer le trajet.';
          return;
        }
        const { city, time, km, via } = town.dataset;
        const road = [...document.querySelectorAll('[data-road]')].find((r) => r.dataset.road === city);
        route.setAttribute('d', road.getAttribute('d'));
        trip.replaceChildren(
          element('strong', city + ' · ≈ ' + time + ' · ' + km + ' km'),
          element('span', 'Via ' + via),
          element('small', 'En voiture depuis le centre, hors trafic et neige.'),
        );
      };
      for (const city of cities) {
        function select() {
          origin.value = city.dataset.city;
          chooseCity();
        }
        city.addEventListener('click', select);
        city.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            select();
          }
        });
      }
      origin.addEventListener('change', chooseCity);
      chooseCity();
      document.querySelector('[data-osm]').href =
        'https://www.openstreetmap.org/?mlat=' + lat + '&mlon=' + lng + '#map=16/' + lat + '/' + lng;
    }
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  },
  { once: true },
);

// Préférences locales. Aucune inscription et aucun envoi à un tiers.
const theme = document.querySelector('#theme');
function setTheme(value) {
  const dark = value === 'dark' || (value === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}
if (theme) {
  theme.value = readLocal('appearance', 'auto');
  setTheme(theme.value);
  theme.onchange = () => {
    setTheme(theme.value);
    saveLocal('appearance', theme.value);
  };
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => setTheme(theme.value));
}
function watchReport(b, offline, trails) {
  const opt = document.querySelector('#watch');
  if (!opt || !b || offline || !b.current) return;
  const key = 'bz-watch';
  let enabled = false;
  try {
    enabled = sessionStorage.getItem(key) === 'yes';
  } catch {
    return;
  }
  const note = opt.nextElementSibling;
  opt.hidden = false;
  function render() {
    opt.textContent = enabled ? 'Désactiver les alertes' : 'M’avertir des ouvertures';
    opt.setAttribute('aria-pressed', String(enabled));
  }
  const ids = trails.filter((t) => t.status === 'open').map((t) => t.id);
  const remember = () => sessionStorage.setItem('bz-seen', JSON.stringify({ date: b.date, ids }));
  opt.onclick = async () => {
    enabled = !enabled;
    sessionStorage.setItem(key, enabled ? 'yes' : 'no');
    remember();
    render();
    if (enabled && 'Notification' in window && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {
        /* Alerte dans la page */
      }
    }
    note.textContent = enabled
      ? 'Alertes actives à chaque actualisation dans cet onglet.'
      : 'Alertes désactivées.';
  };
  render();
  if (!enabled) return;
  let seen;
  try {
    seen = JSON.parse(sessionStorage.getItem('bz-seen'));
  } catch {
    return;
  }
  remember();
  if (!seen || seen.date !== b.date) return;
  const added = trails.filter((t) => ids.includes(t.id) && !seen.ids.includes(t.id));
  if (!added.length) return;
  const message = 'Nouvelles ouvertures au bulletin · ' + added.map((t) => t.name).join(', ');
  note.textContent = message;
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification('Le Barioz', { body: message });
    } catch {
      /* Notification système indisponible */
    }
  }
}

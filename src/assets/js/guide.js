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
  root.append(form, result);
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
      classique: 'Ski classique',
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
      }
    }
    if (missing) {
      result.textContent = 'Tarif à vérifier auprès du foyer.';
      return;
    }
    result.replaceChildren(
      'Estimation · ' + total + (total > 1 ? ' personnes' : ' personne'),
      element('strong', money.format((entries + gear) / 100)),
      'Accès ' + money.format(entries / 100),
      element('br'),
      'Location ' + money.format(gear / 100),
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

document.addEventListener(
  'guide:ready',
  ({ detail: { tarifs, settings } }) => {
    const budget = document.querySelector('[data-budget]');
    if (budget) dailyBudget(budget, tarifs.tables);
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
    if (trails)
      filters(
        trails,
        { all: 'Tout le domaine', ski: 'Ski de fond', raq: 'Raquettes', open: 'Ouvertures confirmées' },
        (key) => {
          let n = 0;
          for (const list of document.querySelectorAll('.trail-list')) {
            for (const row of list.children) {
              row.hidden =
                key === 'open'
                  ? !row.classList.contains('open')
                  : key !== 'all' && !list.hasAttribute('data-trails-' + key);
              if (!row.hidden) n++;
            }
            list.closest('.panel').hidden = !list.querySelector('.trail:not([hidden])');
          }
          return n ? n + ' itinéraire' + (n > 1 ? 's' : '') : 'Aucune ouverture confirmée pour le moment.';
        },
      );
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

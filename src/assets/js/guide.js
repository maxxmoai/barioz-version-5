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
  const pick = (...args) => cents(tables, ...args);
  const prices = {
    classique: pick('location', /^Alternatif · Adulte 17-70 ans$/i, 'Journée'),
    skating: pick('location', /^Skating · Adulte 17-70 ans$/i, 'Journée'),
    raquettes: pick('location', /^Raquettes .*· Adulte$/i, 'Journée'),
  };
  const pass = pick('forfaits', /^Adultes /, '1 jour');
  const ticket = pick('raquettes', /^Ticket raquettes$/i, 'Tarif');
  const title = element('h2', 'Combien coûte ma journée ?');
  const controls = element('div', null, { class: 'choices' });
  const activity = element('select', null, { id: 'activity' });
  for (const [key, label] of Object.entries({
    classique: 'Ski classique',
    skating: 'Skating',
    raquettes: 'Raquettes',
  })) {
    activity.append(element('option', label, { value: key }));
  }
  const label = element('label', 'Activité', { for: 'activity' });
  label.append(activity);
  const rental = element('input', null, { type: 'checkbox', id: 'rental' });
  rental.checked = true;
  const include = element('label', null, { class: 'rental' });
  include.append(rental, 'Louer le matériel');
  controls.append(label, include);
  const result = element('output', null, { for: 'activity rental', 'aria-live': 'polite' });
  const copy = element('div');
  copy.append(
    title,
    element('p', 'Estimation pour un adulte de 17 à 70 ans, hors réductions et support magnétique.'),
    controls,
  );
  root.append(copy, result);
  function update() {
    const walk = activity.value === 'raquettes';
    const entry = walk ? ticket : pass;
    const equipment = rental.checked ? prices[activity.value] : 0;
    if (entry == null || equipment == null) {
      result.textContent = 'Tarif à vérifier auprès du foyer.';
      return;
    }
    const items = [(walk ? 'Ticket ' : 'Forfait ') + money.format(entry / 100)];
    if (rental.checked) items.push('location ' + money.format(equipment / 100));
    result.replaceChildren(element('strong', money.format((entry + equipment) / 100)), items.join(' + '));
  }
  controls.addEventListener('change', update);
  update();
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
      const chooseCity = () => {
        const url = new URL('https://www.google.com/maps/dir/');
        url.searchParams.set('api','1');
        url.searchParams.set('destination',lat+','+lng);
        url.searchParams.set('travelmode','driving');
        if (origin.value) url.searchParams.set('origin',origin.value+', France');
        directions.href = url.href;
        document.querySelectorAll('[data-city]').forEach(g=>g.classList.toggle('selected',g.dataset.city===origin.value));
      };
      origin.addEventListener('change',chooseCity);
      chooseCity();
      document.querySelector('[data-osm]').href =
        'https://www.openstreetmap.org/?mlat=' + lat + '&mlon=' + lng + '#map=16/' + lat + '/' + lng;
    }
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  },
  { once: true },
);

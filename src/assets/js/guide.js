import {cents} from './prices.js';
// Les outils de préparation utilisent les mêmes données que les tableaux affichés.
function element(tag, text, attrs = {}) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

const money = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
function dailyBudget(root, tables, facts) {
  const title = element('h2', 'Calculer ma sortie');
  const list = element('div', null, { class: 'party' });
  const add = element('button', '+ Ajouter une personne', { type: 'button' });
  const result = element('output', null, { 'aria-live': 'polite', 'aria-atomic': 'true' });
  const form = element('div', null, { class: 'estimate' });
  form.append(
    title,
    list,
    add,
    element('p', 'Hors offres de groupe. Pour les moins de 6 ans, demandez le tarif au foyer.'),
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
      adult: facts.adult,
      junior: facts.junior,
      student: facts.student,
      reduced: facts.reduced,
      senior: facts.senior,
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
    let card = false, entries = 0,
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
      if(!walk&&pass.checked)card=true;
      const entry = !pass.checked ? 0 : walk
        ? cents(tables,'raquettes','walk','day')
        : cents(tables,'forfaits',profile==='student'?'reduced':profile,'day');
      const discounted=['junior','reduced','senior'].includes(profile);
      const equipment=walk?'walk':(activity.value==='skating'?'skating':'classic')+(discounted?'-low':'');
      const price=rental.checked?cents(tables,'location',equipment,duration.value):0;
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
              (pass.checked?' · accès journée':' · sans accès') +
              (rental.checked?' · location '+duration.selectedOptions[0].textContent:' · sans location') +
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
      card?element('small','Hors support magnétique obligatoire · prix à vérifier au foyer.'):'' ,
    );
  }
  document.addEventListener('guide:refresh',({detail})=>{
    tables=detail.tarifs.tables;
    update();
  });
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
function routePicker(root, trails, facts) {
  const routes = Object.fromEntries(
    trails.map(({ id }) => {
      const value = (k) => facts[id + '_' + k];
      return [
        id,
        [
          value('km'),
          Number(value('level')),
          value('x'),
          value('y'),
          value('description'),
          value('rise'),
          value('time'),
        ],
      ];
    }),
  );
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
  const activity = field('Pratique', ['Toutes', 'Ski classique', 'Skating', 'Raquettes', 'Ski de fond'], 'sport');
  const level = field(
    'Niveau',
    ['Tous', 'Vert · découverte', 'Bleu · intermédiaire', 'Rouge · difficile', 'Noir · expert'],
    'level',
  );
  const length = field(
    'Distance',
    ['Toutes', 'Moins de 3 km', '3 à 5 km', 'Plus de 5 km'],
    'km',
  );
  const origin=field('Départ',['Tous','Foyer','Refuge'],'start');
  const state = field('Bulletin', ['Tous les états', 'Ouvert au bulletin', 'Fermé', 'Non renseigné'], 'state');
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
  favorite.setAttribute('aria-pressed',String(params.get('fav')==='1'));
  for (const [key, text] of Object.entries(choices)) {
    const btn = element('button', text, { class: 'chip-btn', type: 'button', value: key });
    btn.onclick = () => {
      if(key==='all'){
        for(const select of group.querySelectorAll('select'))select.selectedIndex=0;
        favorite.setAttribute('aria-pressed','false');
      }
      if(key==='ski')activity.selectedIndex=4;
      if(key==='raq')activity.selectedIndex=3;
      if(key==='open')state.selectedIndex=1;
      apply();
    };
    quick.append(btn);
  }
  quick.append(favorite);
  root.append(quick, group, counter);
  group.onchange=()=>apply();
  document.addEventListener('guide:refresh',()=>apply(false));
  const fields=[...group.querySelectorAll('select')];
  window.addEventListener('popstate',()=>{
    const p=new URLSearchParams(location.search);
    for(const select of fields)select.selectedIndex=Number(p.get(select.name))||0;
    favorite.setAttribute('aria-pressed',String(p.get('fav')==='1'));
    apply(false);
  });
  function apply(record=true) {
    let n=0;
    const url=new URL(location.href);
    for(const select of fields){
      if(select.selectedIndex>0)url.searchParams.set(select.name,select.value);
      else url.searchParams.delete(select.name);
    }
    if(onlySaved())url.searchParams.set('fav','1');else url.searchParams.delete('fav');
    if(record&&url.href!==location.href)history.pushState(null,'',url);
    const pressed={
      all:!onlySaved()&&fields.every(f=>!f.selectedIndex),
      ski:[1,2,4].includes(activity.selectedIndex),raq:activity.selectedIndex===3,open:state.selectedIndex===1
    };
    for(const btn of quick.querySelectorAll('[value]'))btn.setAttribute('aria-pressed',String(pressed[btn.value]));
    for (const row of document.querySelectorAll('.trail')) {
      const id = row.dataset.id;
      const [km, difficulty] = routes[id] || [];
      const ski = id.startsWith('s');
      const trip = row.querySelector('.path-info a');
      if (trip && ski)
        trip.href =
          '/foyer?route=' +
          id +
          '&sport=' +
          (activity.selectedIndex === 2 ? 'skating' : 'classique') +
          '#budget';
      const dist = km < 3 ? 1 : km <= 5 ? 2 : 3;
      const filterStatus = ['', 'open', 'closed', 'unknown'][state.selectedIndex];
      row.hidden =
        (onlySaved() && !saved.has(id)) ||
        (origin.selectedIndex>0 && facts[id+'_start']!==origin.selectedOptions[0].text) ||
        (activity.selectedIndex > 0 && (activity.selectedIndex === 3) === ski) ||
        (level.selectedIndex > 0 && level.selectedIndex !== difficulty + 1) ||
        (length.selectedIndex > 0 && length.selectedIndex !== dist) ||
        (!!filterStatus && row.dataset.report!==filterStatus);
      if (!row.hidden) n++;
    }
    for (const list of document.querySelectorAll('.trail-list'))
      list.closest('.panel').hidden = !list.querySelector('.trail:not([hidden])');
    counter.textContent = n ? n + ' parcours' : origin.selectedIndex===1&&level.selectedIndex===1&&state.selectedIndex===1 ?
      'Aucune verte annoncée ouverte au départ du foyer. Les départs au refuge nécessitent une montée. Demandez conseil au foyer.' :
      'Aucun parcours pour ces critères. Essayez « Tout ».';
  }
  for (const row of document.querySelectorAll('.trail')) {
    const id = row.dataset.id,
      t = trails.find((t) => t.id === id);
    if (!routes[id] || !t) continue;
    const [km, d, x, y, description, rise, time] = routes[id];
    const ski = t.kind === 'ski';
    const start = facts[id + '_start'];
    const detail = element('details');
    const summary = element('summary');
    const name = row.querySelector('.trail__name');
    const grade = ski ? levels[d] : d === 0 ? 'Vert · facile' : d === 1 ? 'Bleu · moyen' : levels[d];
    name.append(
      element('span', grade + ' · ' + String(km).replace('.', ',') + ' km · Départ '+start+(start==='Refuge'?' · montée à ajouter':''), { class: 'trail__sub' }),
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
    const metrics = [rise !== '' ? 'Dénivelé ' + rise + ' m' : '', time].filter(Boolean);
    if (metrics.length) info.append(element('p', metrics.join(' · ')));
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
  apply(false);
}

document.addEventListener(
  'guide:ready',
  ({ detail: { tarifs, settings, trails: allTrails, bulletin, staleAt } }) => {
    const budget = document.querySelector('[data-budget]');
    if (budget) {
      dailyBudget(budget, tarifs.tables, settings.facts);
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
    eventFilters();
    const trails = document.querySelector('[data-trail-filter]');
    if (trails) routePicker(trails, allTrails, settings.facts);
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
        const { city } = town.dataset;
        const key = 'drive_' + cities.indexOf(town) + '_';
        const time = settings.facts[key + 'time'];
        const km = String(settings.facts[key + 'km']).replace('.', ',');
        const via = settings.facts[key + 'via'];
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
  if(!opt)return;
  opt.parentElement.hidden=!!(!b||offline||!b.current);
  if(opt.parentElement.hidden)return;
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
  const ids = trails.filter((t) => t.accessible).map((t) => t.id);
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

function eventFilters(){
    const events = document.querySelector('[data-event-filter]');
    if (events) {
      const was=events.querySelector('[aria-pressed=true]')?.value;
      events.replaceChildren();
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
      if(was) events.querySelector('button[value="'+was+'"]')?.click();
    }
}
document.addEventListener('guide:refresh',({detail:d})=>{
  watchReport(d.bulletin,d.staleAt,d.trails);
  eventFilters();
});

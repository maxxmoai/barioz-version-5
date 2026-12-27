import {access,exceptionFor,outsideSkiHours,parisDay} from './access.js';
import {cents} from './prices.js';
// Espace équipe : application d'une seule page, sans dépendance.
// Les droits affichés viennent de /api/me ; le serveur revérifie TOUT (l'interface n'est qu'un confort).
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'style') { for (const d of String(v).split(';')) { const i = d.indexOf(':'); if (i > 0) el.style.setProperty(d.slice(0, i).trim(), d.slice(i + 1).trim()); } }
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(kid));
  return el;
}

async function api(method, path, body) {
  const r = await fetch(`/api${path}`, {
    method, credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || `Erreur ${r.status}`); e.status = r.status; throw e; }
  return j;
}

let toastTimer;
function toast(msg, err = false) {
  document.querySelector('.toast')?.remove();
  const t = h('div', { class: `toast${err ? ' err' : ''}`, role: 'status', text: msg });
  document.body.append(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), 3500);
}
const guard = (fn) => async (...a) => {
  try { return await fn(...a); } catch (e) {
    if (e.status === 401) { me = null; await boot(); return; }
    toast(e.message, true);
  }
};

const TZ = 'Europe/Paris';
const dt = (iso) => (iso ? new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '—');

let me = null;
let pub = null;
let tab = location.hash === '#coach' ? 'coach' : 'today';
const can = (p) => me?.perms?.includes(p);
const readOnly = () => !!me?.readOnly;

// File d'attente : les écritures partent une par une, dans l'ordre (pas de mises à jour perdues).
let queue = Promise.resolve();
const enqueue = (fn) => { const run = queue.then(fn); queue = run.catch(() => {}); return run; };
const loadPub = () => api('GET', '/public?fresh=1');


// ---------------- connexion ----------------
function loginView() {
  const err = h('p', { class: 'notice alert', hidden: true, role: 'alert' });
  const form = h('form', { class: 'card login stack', onsubmit: guard(async (e) => {
    e.preventDefault();
    err.hidden = true;
    try {
      await api('POST', '/login', { email: form.email.value, password: form.password.value });
      await boot();
    } catch (x) { err.textContent = x.message; err.hidden = false; }
  }) },
  h('h1', { text: location.hash === '#coach' ? 'Espace coach' : 'Espace équipe' }),
  h('p', { class: 'muted', text: 'Foyer, dameurs, bénévoles et coachs.' }),
  err,
  h('label', { class: 'f' }, 'E-mail', h('input', { type: 'email', name: 'email', autocomplete: 'username', required: true })),
  h('label', { class: 'f' }, 'Mot de passe', h('input', { type: 'password', name: 'password', autocomplete: 'current-password', required: true })),
  h('button', { class: 'btn big', type: 'submit', text: 'Se connecter' }),
  h('a', { href: '/', text: '← Retour au site', style: 'text-align:center;padding:12px 0' }));
  form.prepend(h('a',{class:'brand',href:'/'},
    h('img',{src:'/assets/img/logo.png',alt:'Espace Nordique du Barioz',width:406,height:168}),
    h('span',{class:'sr',text:'Accueil'})));
  app.replaceChildren(form);
  if (matchMedia('(pointer: fine)').matches) form.email.focus();
}

// ---------------- onglet Aujourd'hui ----------------
function todayView() {
  for(const t of pub.trails)if(t.status==='open'&&t.confirmedDay!==parisDay())t.status='unknown';
  const c = pub.conditions;
  const wrap = h('div', { class: 'stack' });
  const stateOf = (k) => (can(k) ? {} : { disabled: true });
  const lock = (k) => (can(k) ? '' : 'locked');

  const repaints = [];
  const syncTop = () => repaints.forEach((fn) => fn());
  let displayedDay=parisDay();
  const checkDate=()=>{
    if(!wrap.isConnected)return;
    if(displayedDay!==parisDay()){
      displayedDay=parisDay();
      for(const row of pub.trails)if(row.status==='open'&&row.confirmedDay!==displayedDay)row.status='unknown';
      syncTop();
    }
    setTimeout(checkDate,60010-Date.now()%60000);
  };
  setTimeout(checkDate,60010-Date.now()%60000);
  if (can('trails.groomed')) {
    const lastP = h('p', { class: 'hint' });
    const allBtn = h('button', { class: 'btn btn--ember big', type: 'button',
      onclick: guard(async () => {
        const ids = pub.trails.filter((t) => t.kind === 'ski' && t.status === 'open').map((t) => t.id);
        if (!ids.length) return;
        allBtn.disabled = true;
        try {
          await enqueue(() => api('POST', '/trails/groomed', { all: true }));
          const now = new Date().toISOString();
          pub.trails.forEach((t) => { if (ids.includes(t.id)) t.groomedAt = now; });
          c.lastGroomedAt = now;
          syncTop(); toast('Damage enregistré');
        } finally { syncTop(); }
      }) });
    repaints.push(() => {
      const openSki = pub.trails.filter((t) => t.kind === 'ski' && t.status === 'open').length;
      lastP.textContent = c.lastGroomedAt ? `Dernier damage enregistré : ${dt(c.lastGroomedAt)}` : 'Aucun damage enregistré.';
      allBtn.disabled = openSki === 0;
      allBtn.textContent = openSki ? `J’ai damé les ${openSki} pistes ouvertes` : 'Ouvrez d’abord des pistes (ci-dessous)';
    });
    wrap.append(h('div', { class: 'card' }, h('h2', { text: 'Damage' }), lastP, allBtn,
      h('p', { class: 'hint', text: 'Pour une seule piste, utilisez le bouton « Damée » dans la liste plus bas.' })));
    syncTop();
  }

  // champ de mesure : valeur manuelle récente préremplie, sinon vide + estimation météo en indication
  const mField = (key, label, attrs, perm) => {
    const src = c.sources?.[key];
    const est = c.estimates?.[key];
    const input = h('input', { name: key, type: 'number', inputmode: 'decimal', ...attrs,
      value: src === 'manual' ? c[key] : (src === 'old' ? c[key] : ''), placeholder: est != null ? `estimation météo : ${est}` : '',
      oninput: (e) => { e.target.dataset.touched = '1'; }, ...stateOf(perm) });
    const note = src === 'manual' ? null : src === 'meteo' ? `Affiché sur le site : ${c[key]} (estimation météo)` : src === 'old' ? 'Ancienne saisie (plus de 30 h)' : null;
    return h('label', { class: 'f' }, label, input, note ? h('span', { class: 'mini', text: note }) : null);
  };

  // conditions
  const snowStates = Object.entries(pub.snowStates);
  const f = h('form', { class: 'card stack', onsubmit: guard(async (e) => {
    e.preventDefault();
    const body = {};
    // Seuls les champs touchés sont envoyés : une valeur ancienne non modifiée ne reçoit pas une date « fraîche ».
    const dirty = (el) => el.dataset.touched === '1';
    if (can('conditions.season')) body.season = f.season.value;
    if (can('conditions.snowFoyer') && dirty(f.snowFoyer)) body.snowFoyer = f.snowFoyer.value;
    if (can('conditions.snowRefuge') && dirty(f.snowRefuge)) body.snowRefuge = f.snowRefuge.value;
    if (can('conditions.measures')) {
      if (dirty(f.airTemp)) body.airTemp = f.airTemp.value;
      body.snowTemp = f.snowTemp.value;
      if (dirty(f.humidity)) body.humidity = f.humidity.value;
      body.snowStates = [...f.querySelectorAll('input[name=ss]:checked')].map((x) => x.value);
    }
    if (can('conditions.avalanche')) body.avalancheRisk = f.avalancheRisk.value;
    if (can('conditions.message')) { body.message = f.message.value; body.messageLevel = f.messageLevel.value; }
    body.revision=c.revision??0;
    await enqueue(() => api('PUT', '/conditions', body));
    pub = await loadPub();
    await render();
    toast('Conditions enregistrées');
  }) },
  h('h2', { text: 'Conditions du matin' }),
  h('div', { class: `grid2 ${lock('conditions.season')}` },
    h('label', { class: 'f' }, 'Saison', h('select', { name: 'season', ...stateOf('conditions.season') },
      ...[['closed', 'Non ouverte'], ['partial', 'Ouverture partielle'], ['open', 'Ouverte']].map(([v, l]) => h('option', { value: v, text: l, selected: c.season === v }))))),
  h('div', { class: 'grid2' },
    h('div', { class: lock('conditions.snowFoyer') }, mField('snowFoyer', 'Neige au foyer (cm)', { min: 0 }, 'conditions.snowFoyer')),
    h('div', { class: lock('conditions.snowRefuge') }, mField('snowRefuge', 'Neige au refuge (cm)', { min: 0 }, 'conditions.snowRefuge'))),
  h('p', { class: 'hint auto-hint', text: 'Champ vide = le site affiche automatiquement une estimation météo. Une valeur saisie reste affichée 30 h, puis l’estimation reprend si elle n’est pas mise à jour.' }),
  h('div', { class: `grid2 ${lock('conditions.measures')}` },
    mField('airTemp', 'Température de l’air (°C)', { step: '0.5' }, 'conditions.measures'),
    h('label', { class: 'f' }, 'Température de la neige (°C)', h('input', { name: 'snowTemp', type: 'number', inputmode: 'decimal', step: '0.5', value: c.snowTemp ?? '', ...stateOf('conditions.measures') })),
    mField('humidity', 'Humidité (%)', { min: 0, max: 100 }, 'conditions.measures')),
  h('div', { class: lock('conditions.measures') }, h('p', { class: 'mini', style: 'margin:0 0 8px;font-weight:600', text: 'État de la neige' }),
    h('div', { class: 'chips-sel' }, ...snowStates.map(([k, l]) => h('label', {}, h('input', { type: 'checkbox', name: 'ss', value: k, checked: c.snowStates?.includes(k), ...stateOf('conditions.measures') }), l)))),
  h('div', { class: `grid2 ${lock('conditions.avalanche')}` },
    h('label', { class: 'f' }, 'Risque d’avalanche', h('select', { name: 'avalancheRisk', ...stateOf('conditions.avalanche') },
      h('option', { value: '', text: 'Non communiqué' }), ...[1, 2, 3, 4, 5].map((n) => h('option', { value: n, text: `${n} / 5`, selected: c.avalancheRisk === n }))))),
  h('div', { class: lock('conditions.message') },
    h('label', { class: 'f' }, 'Message affiché sur le site', h('textarea', { name: 'message', maxlength: 400, ...stateOf('conditions.message') }, c.message || '')),
    h('label', { class: 'f', style: 'margin-top:10px;max-width:240px' }, 'Type de message', h('select', { name: 'messageLevel', ...stateOf('conditions.message') },
      h('option', { value: 'info', text: 'Information', selected: c.messageLevel !== 'alert' }), h('option', { value: 'alert', text: 'Alerte (rouge)', selected: c.messageLevel === 'alert' })))),
  h('button', { class: 'btn big', type: 'submit', text: 'Enregistrer les conditions' }));
  const formCard = f;

  // pistes : l'écran change immédiatement, l'envoi se fait en arrière-plan (retour arrière + message si échec)
  const trailRow = (t) => {
    const sub = h('span', { class: 'sub' });
    const sw = h('button', { type: 'button', disabled: !can('trails.status') });
    const gr = t.kind === 'ski' && can('trails.groomed') ? h('button', { type: 'button', class: 'btn sm', text: 'Damée' }) : null;
    let busy = false;
    const paint = () => {
      const open = t.status === 'open' && (busy||t.confirmedDay===parisDay());
      sw.className = `switch ${open ? 'on' : 'off'}${busy ? ' pending' : ''}`;
      sw.textContent = open ? 'Ouverte' : t.status!=='closed'?'À confirmer':'Fermée';
      sw.setAttribute('aria-label', `${t.name} : ${sw.textContent}, cliquer pour changer`);
      sub.textContent = t.kind === 'ski' && t.groomedAt ? `damée ${dt(t.groomedAt)}` : '';
      if (gr) gr.disabled = !open || busy;
    };
    sw.onclick = () => {
      if (busy) return; // un seul changement à la fois par piste : pas d'aller-retour involontaire
      const prev = t.status; const next = prev === 'open' && t.confirmedDay===parisDay() ? 'closed' : 'open';
      t.status = next; busy = true; paint(); syncTop();
      enqueue(() => api('PATCH', `/trails/${t.id}`, { status: next, revision:t.revision??0 }))
        .then(saved=>Object.assign(t,saved))
        .catch(guard(async (e) => { t.status = prev; throw e; }))
        .finally(() => { busy = false; paint(); syncTop(); });
    };
    if (gr) gr.onclick = () => {
      if (busy) return;
      const prev = t.groomedAt; t.groomedAt = new Date().toISOString(); busy = true; paint();
      enqueue(() => api('POST', '/trails/groomed', { ids: [t.id] }))
        .then(() => toast(`${t.name} : damage enregistré`))
        .catch(guard(async (e) => { t.groomedAt = prev; throw e; }))
        .finally(() => { busy = false; paint(); });
    };
    paint();
    repaints.push(paint);
    return h('div', { class: 'trail-row' },
      h('div', { class: 'name' }, `${t.num}. ${t.name}`, sub),
      h('div', { class: 'acts' }, sw, gr),
      can('trails.status') ? (() => {
        const sum = h('summary', { text: t.note ? `Remarque : ${t.note}` : 'Ajouter une remarque' });
        const inp = h('input', { class: 'note', type: 'text', maxlength: 160, 'aria-label': `Remarque pour ${t.name}`, placeholder: 'Ex. passage délicat, verglas…', value: t.note || '',
          onchange: guard(async (e) => { const saved=await enqueue(() => api('PATCH', `/trails/${t.id}`, { note: e.target.value,revision:t.revision??0 })); t.revision=saved.revision; t.note = e.target.value; sum.textContent = t.note ? `Remarque : ${t.note}` : 'Ajouter une remarque'; toast('Remarque enregistrée'); }) });
        return h('details', { class: 'note-d', }, sum, inp);
      })() : null);
  };
  const rows = (kind) => pub.trails.filter((t) => t.kind === kind).map(trailRow);
  wrap.append(h('div', { class: 'card' }, h('h2', { text: 'Pistes de ski' }), ...rows('ski')),
    h('div', { class: 'card' }, h('h2', { text: 'Itinéraires raquette' }), ...rows('raquette')));
  wrap.append(formCard);
  return wrap;
}

// ---------------- événements ----------------
async function eventsView() {
  const events = await api('GET', '/events');
  const wrap = h('div', { class: 'stack' });
  const form = h('form', { class: 'card stack', onsubmit: guard(async (e) => {
    e.preventDefault();
    const body = { title: form.title.value, date: form.date.value, dateEnd: form.dateEnd.value || undefined, kind: form.kind.value,
      subtitle: form.subtitle.value, description: form.description.value, price: form.price.value, link: form.link.value, published: form.published.checked };
    if(form.dataset.id)body.revision=events.find(item=>item.id===form.dataset.id)?.revision??0;
    if (form.dataset.id) await api('PUT', `/events/${form.dataset.id}`, body); else await api('POST', '/events', body);
    await refresh(); toast('Événement enregistré');
  }) },
  h('h2', { text: 'Ajouter / modifier un événement' }),
  h('div', { class: 'grid2' },
    h('label', { class: 'f' }, 'Titre', h('input', { name: 'title', type: 'text', required: true, maxlength: 140 })),
    h('label', { class: 'f' }, 'Type', h('select', { name: 'kind' }, ...[['sport', 'Sport'], ['soiree', 'Soirée musique'], ['stage', 'Stage'], ['autre', 'Autre']].map(([v, l]) => h('option', { value: v, text: l })))),
    h('label', { class: 'f' }, 'Date', h('input', { name: 'date', type: 'date', required: true })),
    h('label', { class: 'f' }, 'Date de fin (optionnel)', h('input', { name: 'dateEnd', type: 'date' }))),
  h('label', { class: 'f' }, 'Sous-titre (lieu, style de musique…)', h('input', { name: 'subtitle', type: 'text', maxlength: 200 })),
  h('label', { class: 'f' }, 'Description (optionnel)', h('textarea', { name: 'description', maxlength: 1500 })),
  h('div', { class: 'grid2' },
    h('label', { class: 'f' }, 'Tarif (optionnel)', h('input', { name: 'price', type: 'text', maxlength: 60 })),
    h('label', { class: 'f' }, 'Lien « en savoir plus » (optionnel)', h('input', { name: 'link', type: 'url', placeholder: 'https://' }))),
  h('label', { class: 'chips-sel' }, h('label', {}, h('input', { type: 'checkbox', name: 'published', checked: true }), 'Visible sur le site')),
  h('div', { class: 'row' }, h('button', { class: 'btn', type: 'submit', text: 'Enregistrer' }),
    h('button', { class: 'btn btn--ghost', type: 'button', text: 'Nouveau', onclick: () => { form.reset(); delete form.dataset.id; form.published.checked = true; } })));
  const fill = (e) => {
    form.dataset.id = e.id;
    form.title.value = e.title; form.kind.value = e.kind; form.date.value = e.date; form.dateEnd.value = e.dateEnd || '';
    form.subtitle.value = e.subtitle || ''; form.description.value = e.description || ''; form.price.value = e.price || ''; form.link.value = e.link || '';
    form.published.checked = e.published; form.scrollIntoView({ behavior: 'smooth' });
  };
  wrap.append(form, h('div', { class: 'card' }, h('h2', { text: 'Programme' }),
    ...events.map((e) => h('div', { class: 'ev-item' },
      h('div', { class: 'd', text: e.date.split('-').reverse().join('/') }),
      h('div', { class: 't' }, e.title, h('small', { text: e.subtitle || '' })),
      h('span', { class: `tag${e.published ? '' : ' off'}`, text: e.published ? e.kind : 'masqué' }),
      h('button', { class: 'btn btn--ghost sm', type: 'button', text: 'Modifier', onclick: () => fill(e) }),
      h('button', { class: 'btn danger sm', type: 'button', text: 'Suppr.', onclick: guard(async () => { if (confirm(`Supprimer « ${e.title} » ?`)) { await api('DELETE', `/events/${e.id}`); await refresh(); toast('Supprimé'); } }) })))));
  return wrap;
}

// ---------------- tarifs ----------------
function tarifsView() {
  const data = structuredClone(pub.tarifs);
  const preview=h('p',{class:'hint',role:'status'});
  function calculate(){
    const a=cents(data.tables,'forfaits','adult','day');
    const b=cents(data.tables,'location','classic','day');
    preview.textContent='Simulation avant enregistrement · Adulte, accès et classique journée · '+(a==null||b==null?'Tarif incomplet':((a+b)/100).toFixed(2).replace('.',',')+' € hors support');
  }
  const wrap = h('div', { class: 'stack' });
  const draw = () => {
    calculate();
    wrap.oninput=calculate;
    wrap.replaceChildren(preview,...data.tables.map((t) => h('details', { class: 'card price-edit',open:t.id==='forfaits' },
      h('summary', { text: t.title }),
      h('div', { class: 'grid2' },
        h('label', { class: 'f' }, 'Titre', h('input', { type: 'text', value: t.title, oninput: (e) => { t.title = e.target.value; } })),
        h('label', { class: 'f' }, 'Phrase d’introduction', h('input', { type: 'text', value: t.intro, oninput: (e) => { t.intro = e.target.value; } }))),
      h('div', { class: 'table-scroll' }, h('table', { class: 'adm-t' },
        h('thead', {}, h('tr', {}, ...t.columns.map((col, i) => h('th', {}, h('input', { type: 'text', value: col, 'aria-label': `En-tête colonne ${i + 1}`, oninput: (e) => { t.columns[i] = e.target.value; } })) ), h('th'))),
        h('tbody', {}, ...t.rows.map((r, ri) => h('tr', {}, ...t.columns.map((_, ci) => h('td', {}, h('input', { type: 'text', value: r[ci] ?? '', 'aria-label': `Ligne ${ri + 1}, colonne ${ci + 1}`, oninput: (e) => { r[ci] = e.target.value; } }))),
          h('td', {}, h('button', { class: 'btn danger sm', type: 'button', text: '✕', 'aria-label': 'Supprimer la ligne', onclick: () => { t.rows.splice(ri, 1); t.rowIds?.splice(ri,1); draw(); } }))))))),
      h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { class: 'btn btn--ghost sm', type: 'button', text: '+ Ajouter une ligne', onclick: () => { t.rows.push(t.columns.map(() => '')); t.rowIds?.push(null); draw(); } })),
      h('label', { class: 'f', style: 'margin-top:12px' }, 'Note sous le tableau', h('textarea', { oninput: (e) => { t.note = e.target.value; } }, t.note || '')),
      h('p', { class: 'hint', text: 'Saisissez les montants sans le symbole €, il est ajouté automatiquement (ex. 62 / 80).' }))),
    h('button', { class: 'btn big', type: 'button', text: 'Enregistrer les tarifs', onclick: guard(async () => { await api('PUT', '/tarifs', data); await refresh(); toast('Tarifs enregistrés'); }) }));
  };
  draw();
  return wrap;
}

// ---------------- réglages ----------------
async function settingsView() {
  const {settings:s,groups:catalog} = await api('GET', '/settings?editor=1');
  const fields = [
    ['phone', 'Téléphone du foyer'], ['address', 'Adresse / courrier'], ['hours', 'Horaires du foyer'], ['refugeHours', 'Ouverture du refuge'],
    ['paymentNote', 'Moyens de paiement'], ['reservationUrl', 'Lien de réservation du refuge'], ['webcamUrl', 'Image de la webcam'],
    ['forfaitsUrl', 'Fiche produit Barioz vérifiée (facultatif)'], ['nationalPassUrl', 'Lien pass national'], ['meteoUrl', 'Lien météo'], ['meteoLocalUrl', 'Lien météo locale'],
    ['sevenLauxUrl', 'Lien CO 7 Laux'], ['planPistesPdf', 'PDF plan des pistes'], ['planRaquettePdf', 'PDF parcours raquette'], ['youtubeId', 'Identifiant vidéo YouTube (soirées)'],
    ['webcamPageUrl', 'Page source de la webcam'], ['planPistesImage', 'Image du plan des pistes (aperçu sur /pistes)'],
    ['lat', 'Foyer : latitude (carte + météo)'], ['lng', 'Foyer : longitude (carte + météo)'],
    ['latRefuge', 'Refuge : latitude (carte + météo)'], ['lngRefuge', 'Refuge : longitude (carte + météo)'],
    ['latCret', 'Crêt du Poulet : latitude (carte)'], ['lngCret', 'Crêt du Poulet : longitude (carte)'],
  ];
  const root=h('form',{class:'stack editor',noValidate:true});
  const search=h('input',{type:'search',placeholder:'Rechercher une piste, une ville, un horaire…','aria-label':'Rechercher un réglage'});
  const section=h('select',{'aria-label':'Rubrique'});
  const groups=[...catalog];
  for(const [title,start,end] of [['Coordonnées et accueil',0,5],['Liens et webcam',5,17],['Repères GPS',17,fields.length]]){
    groups.push({section:'Coordonnées et liens',title,fields:fields.slice(start,end).map(([key,label])=>({key,label,type:'text',optional:true,base:true}))});
  }
  const names=[...new Set(groups.map(g=>g.section))];
  for(const name of names)section.append(h('option',{text:name}));
  const panels=[],controls=[];
  const message=h('span',{role:'status'});
  const save=h('button',{class:'btn',type:'submit',text:'Enregistrer',disabled:true});
  function changed(){return controls.filter(item=>item.input.value!==item.saved)}
  function dirty(){
    const n=changed().length;
    save.disabled=!n;
    message.textContent=n?n+' modification'+(n>1?'s':''):'À jour';
  }
  const fold=text=>text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  const empty=h('p',{hidden:true,text:'Aucun réglage trouvé.'});
  function filter(){
    const term=fold(search.value.trim());
    for(const {panel,group,keywords} of panels){
      panel.hidden=term?!keywords.includes(term):section.value!==group.section;
      panel.open=!panel.hidden && (!!term || group.section==='Informations pratiques'|| group.section==='Coordonnées et liens');
    }
    empty.hidden=panels.some(({panel})=>!panel.hidden);
  }
  search.oninput=filter;
  section.onchange=()=>{search.value='';filter()};
  root.append(h('div',{class:'grid2'},section,search),empty);
  for(const group of groups){
    const grid=h('div',{class:'grid2'});
    const panel=h('details',{class:'card'},h('summary',{text:group.title}),grid);
    for(const field of group.fields){
      const {key,label,type,optional,limit,base}=field;
      const options=type==='level'?['Vert','Bleu','Rouge','Noir']:type==='start'?['Foyer','Refuge']:null;
      const numeric=['integer','number','coordinate'].includes(type);
      const input=options?h('select',{},options.map((t,i)=>h('option',{value:type==='level'?String(i):t,text:t}))):
        h('input',{type:numeric?'number':type,required:!optional,
          min:numeric?(type==='coordinate'||optional?0:type==='number'?0.01:1):null,
          max:numeric?limit:null,step:numeric?(type==='number'?'0.01':'1'):null,
          maxlength:!numeric?limit:null});
      input.name=key;
      input.value=(base?s[key]:s.facts[key])??'';
      controls.push({input,base,panel,saved:input.value});
      input.addEventListener('input',dirty);
      grid.append(h('label',{class:'f'},label,input));
    }
    panels.push({panel,group,keywords:fold([group.title,group.section,...group.fields.map(f=>f.label)].join(' '))});
    root.append(panel);
  }
  filter();dirty();
  root.append(h('div',{class:'savebar'},message,h('button',{type:'button',class:'btn btn--ghost',text:'Annuler',onclick:()=>{for(const c of controls)c.input.value=c.saved;dirty()}}),save));
  root.onsubmit=guard(async e=>{
    e.preventDefault();
    const edits=changed();
    if(!edits.length)return;
    const values={},facts={};
    for(const {input,base,panel} of edits){
      if(!input.checkValidity()){
        search.value='';section.value=panels.find(p=>p.panel===panel).group.section;filter();panel.open=true;
        input.reportValidity();return;
      }
      (base?values:facts)[input.name]=input.value;
    }
    if(Object.keys(facts).length)values.facts=facts;
    save.disabled=true;
    try{
      values.revision=s.revision??0;
      const data=await api('PUT','/settings',values);
      s.revision=data.revision;
      for(const c of edits){
        const key=c.input.name;
        c.saved=String((c.base?data:data.facts)[key]??'');
        if(c.input.value===(c.base?values:facts)[key])c.input.value=c.saved;
      }
      pub.settings=data;
      toast('Réglages enregistrés');
    }finally{dirty()}
  });
  return root;
}

// ---------------- équipe & droits ----------------
async function teamView() {
  const [{ users, roles }, perms, tk] = await Promise.all([api('GET', '/users'), api('GET', '/perms'), can('tokens.manage') ? api('GET', '/tokens') : null]);
  const wrap = h('div', { class: 'stack' });

  // comptes
  const addForm = h('form', { class: 'row', style: 'align-items:end;margin-top:14px', onsubmit: guard(async (e) => {
    e.preventDefault();
    await api('POST', '/users', { name: addForm.name.value, email: addForm.email.value, role: addForm.role.value, password: addForm.password.value });
    toast('Compte créé'); await render();
  }) },
  h('label', { class: 'f' }, 'Nom', h('input', { name: 'name', type: 'text', required: true })),
  h('label', { class: 'f' }, 'E-mail', h('input', { name: 'email', type: 'email', required: true })),
  h('label', { class: 'f' }, 'Rôle', h('select', { name: 'role' }, ...Object.entries(roles).map(([k, r]) => h('option', { value: k, text: r.label, selected: k === 'foyer' })))),
  h('label', { class: 'f' }, 'Mot de passe (10 car. min.)', h('input', { name: 'password', type: 'password', minlength: 10, required: true, autocomplete: 'new-password' })),
  h('button', { class: 'btn', type: 'submit', text: 'Créer le compte' }));
  wrap.append(h('div', { class: 'card' }, h('h2', { text: 'Comptes' }),
    h('div', { class: 'table-scroll' }, h('table', { class: 'adm-t' },
      h('thead', {}, h('tr', {}, h('th', { text: 'Nom' }), h('th', { text: 'E-mail' }), h('th', { text: 'Rôle' }), h('th', { class: 'c', text: 'Actif' }), h('th', { text: 'Dernière connexion' }), h('th'))),
      h('tbody', {}, ...users.map((u) => h('tr', {},
        h('td', { text: u.name }), h('td', { text: u.email }),
        h('td', {}, h('select', { 'aria-label': `Rôle de ${u.name}`, onchange: guard(async (e) => { await api('PUT', `/users/${u.id}`, { role: e.target.value }); toast('Rôle modifié'); await render(); }) },
          ...Object.entries(roles).map(([k, r]) => h('option', { value: k, text: r.label, selected: u.role === k })))),
        h('td', { class: 'c' }, h('input', { type: 'checkbox', checked: u.active, 'aria-label': `${u.name} actif`, onchange: guard(async (e) => { await api('PUT', `/users/${u.id}`, { active: e.target.checked }); toast(e.target.checked ? 'Compte activé' : 'Compte désactivé'); await render(); }) })),
        h('td', { class: 'mini', text: dt(u.lastLogin) }),
        h('td', {}, h('button',{class:'btn btn--ghost sm',type:'button',text:'Fermer les sessions',onclick:guard(async()=>{
          if(!confirm('Déconnecter tous les appareils de '+u.name+' ?'))return;
          await api('PUT','/users/'+u.id,{revokeSessions:true});toast('Sessions fermées');
        })}),h('button', { class: 'btn btn--ghost sm', type: 'button', text: 'Nouveau mot de passe', onclick: guard(async () => {
          const pw = prompt(`Nouveau mot de passe pour ${u.name} (10 caractères minimum) :`);
          if (pw) { await api('PUT', `/users/${u.id}`, { password: pw }); toast('Mot de passe modifié'); }
        }) }))))))),
    addForm));

  // matrice
  const matrix = structuredClone(perms.matrix);
  const roleKeys = Object.keys(roles).filter((r) => !roles[r].readOnly);
  const groups = [...new Set(Object.values(perms.permissions).map((p) => p.group))];
  const body = [];
  for (const g of groups) {
    body.push(h('tr', { class: 'grp' }, h('td', { colspan: roleKeys.length + 1, text: g })));
    for (const [key, p] of Object.entries(perms.permissions).filter(([, p2]) => p2.group === g)) {
      body.push(h('tr', {}, h('td', { text: p.label }), ...roleKeys.map((r) => h('td', { class: 'c' },
        h('input', { type: 'checkbox', checked: r === 'admin' ? true : matrix[r].includes(key), disabled: r === 'admin', 'aria-label': `${roles[r].label} : ${p.label}`,
          onchange: (e) => { matrix[r] = e.target.checked ? [...new Set([...matrix[r], key])] : matrix[r].filter((x) => x !== key); } })))));
    }
  }
  wrap.append(h('div', { class: 'card' }, h('h2', { text: 'Table des autorisations' }),
    h('p', { class: 'hint', style: 'margin:0 0 10px', text: 'Cochez ce que chaque rôle a le droit de modifier. L’administrateur a toujours tous les droits. Les changements sont immédiats après enregistrement.' }),
    h('div', { class: 'table-scroll' }, h('table', { class: 'adm-t' },
      h('thead', {}, h('tr', {}, h('th', { text: 'Autorisation' }), ...roleKeys.map((r) => h('th', { class: 'c', text: roles[r].label })))), h('tbody', {}, ...body))),
    h('div', { class: 'row', style: 'margin-top:14px' }, h('button', { class: 'btn', type: 'button', text: 'Enregistrer les autorisations', onclick: guard(async () => { await api('PUT', '/perms', { matrix }); toast('Autorisations enregistrées'); }) }))));

  // accès automatiques
  if (tk) {
    const result = h('div');
    const tf = h('form', { class: 'stack', style: 'margin-top:14px', onsubmit: guard(async (e) => {
      e.preventDefault();
      const out = await api('POST', '/tokens', { name: tf.name.value, perms: [...tf.querySelectorAll('input[name=p]:checked')].map((x) => x.value) });
      result.replaceChildren(h('div', { class: 'callout warn' }, h('p', { text: 'Copiez ce jeton maintenant : il ne sera plus jamais affiché.' }),
        h('div', { class: 'secret', text: out.token }),
        h('p', { class: 'mini', style: 'margin-top:10px', text: `Adresse à appeler : ${location.origin}/api/ingest/grooming (méthode POST, en-tête Authorization: Bearer <jeton>, en-tête Content-Type: application/json, contenu {"all":true} pour « toutes les pistes ouvertes » ou {"ids":["s1","s2"]}). Mesures : /api/ingest/conditions. Sur iPhone : app Raccourcis > « Obtenir le contenu de l’URL » ; sur Android : app HTTP Shortcuts ; sur NAS : un simple curl.` })));
      tf.reset();
    }) },
    h('label', { class: 'f' }, 'Nom de l’accès (ex. « Téléphone du dameur »)', h('input', { name: 'name', type: 'text', required: true })),
    h('div', { class: 'chips-sel' }, ...tk.allowed.map((a) => h('label', {}, h('input', { type: 'checkbox', name: 'p', value: a.key, checked: a.key === 'trails.groomed' }), a.label))),
    h('button', { class: 'btn', type: 'submit', text: 'Créer un accès automatique' }));
    wrap.append(h('div', { class: 'card' }, h('h2', { text: 'Accès automatiques' }),
      h('div', { class: 'callout' },
        h('p', { style: 'margin:0 0 6px;font-weight:600', text: 'À quoi ça sert ?' }),
        h('p', { class: 'mini', style: 'margin:0 0 6px', text: 'Normalement, pour enregistrer un damage il faut se connecter et appuyer sur un bouton. Un « accès automatique » est une clé secrète qui permet à un appareil d’envoyer l’information tout seul, sans compte ni mot de passe : un raccourci sur le téléphone du dameur (un seul appui, ou déclenché à la fin de la tournée), un petit script sur un NAS ou un Raspberry, un capteur de neige.' }),
        h('ol', { class: 'mini', style: 'margin:0 0 6px;padding-left:18px' },
          h('li', { text: 'Vous créez l’accès ci-dessous et cochez ce qu’il a le droit de faire (par défaut : enregistrer un damage).' }),
          h('li', { text: 'Le jeton (« bzd_… ») s’affiche une seule fois : copiez-le dans le raccourci ou le script.' }),
          h('li', { text: 'L’appareil envoie une requête sécurisée à l’adresse du site avec ce jeton ; le site enregistre le damage ou les mesures et l’affiche tout de suite.' })),
        h('p', { class: 'mini', style: 'margin:0', text: 'Un jeton ne donne jamais plus que ce que vous avez coché (jamais les tarifs, les comptes, etc.), chaque usage est daté dans la liste, et vous pouvez le révoquer à tout moment. Il ne remplace pas la saisie manuelle : c’est un confort en plus. Les hauteurs de neige oubliées, elles, sont déjà complétées par la météo sans aucun jeton.' })),

      tk.tokens.length ? h('div', { class: 'table-scroll', style: 'margin-top:12px' }, h('table', { class: 'adm-t' },
        h('thead', {}, h('tr', {}, h('th', { text: 'Nom' }), h('th', { text: 'Droits' }), h('th', { text: 'Dernier usage' }), h('th'))),
        h('tbody', {}, ...tk.tokens.map((t) => h('tr', {}, h('td', { text: t.name }), h('td', { class: 'mini', text: t.perms.join(', ') }), h('td', { class: 'mini', text: t.revoked ? 'révoqué' : dt(t.lastUsedAt) }),
          h('td', {}, t.revoked ? null : h('button', { class: 'btn danger sm', type: 'button', text: 'Révoquer', onclick: guard(async () => { if (confirm(`Révoquer « ${t.name} » ?`)) { await api('DELETE', `/tokens/${t.id}`); await render(); } }) }))))))) : null,
      tf, result));
  }
  return wrap;
}

async function auditView() {
  const log = await api('GET', '/audit');
  return h('div', { class: 'card' }, h('h2', { text: 'Dernières modifications' }), h('div', { class: 'table-scroll' }, h('table', { class: 'adm-t' },
    h('thead', {}, h('tr', {}, h('th', { text: 'Quand' }), h('th', { text: 'Qui' }), h('th', { text: 'Action' }), h('th', { text: 'Détail' }))),
    h('tbody', {}, ...log.map((l) => h('tr', {}, h('td', { class: 'mini', text: dt(l.at) }), h('td', { text: l.by }), h('td', { text: l.action }), h('td', { class: 'mini', text: l.detail })))))));
}

// La fiche ne modifie jamais les ouvertures. On relit le bulletin public, même pour l’admin.
async function coachView() {
  const [{plan}, live] = await Promise.all([api('GET','/coach'),api('GET','/public')]);
  let offset=Date.parse(live.serverTime)-Date.now()||0;
  const today=()=>parisDay(Date.now()+offset);
  const activities = {classique:'Ski classique',skating:'Skating',raquettes:'Raquettes'};
  const field = (name,type,value,attrs={})=>h('input',{name,type,value,required:true,...attrs});
  const label = (text,input)=>h('label',{class:'f'},text,input);
  const day = field('date','date',plan?.date || today());
  const start = field('time','time',plan?.time || '10:00');
  const duration = field('minutes','number',plan?.minutes || 90,{min:15,max:480});
  const size = field('count','number',plan?.count || 1,{min:1,max:150});
  const activity = h('select',{name:'activity'},Object.entries(activities).map(([value,text])=>h('option',{value,text,selected:plan?.activity===value})));
  const trail = h('select',{name:'trail'});
  const goal = field('goal','text',plan?.goal || '',{required:false,maxlength:180,placeholder:'Ex. Travailler la glisse, sans noms de participants'});
  const summary = h('p',{class:'coach-summary'});
  const note = h('p',{class:'notice',role:'status'});
  const check = h('button',{class:'btn btn--ghost',type:'button',text:'Actualiser les conditions',onclick:guard(async()=>{
    check.disabled=true;
    try {
      const current = await api('GET','/public');
      Object.assign(live,current);
      offset=Date.parse(current.serverTime)-Date.now()||0;
      preview();
      toast('Bulletin consulté');
    } finally {check.disabled=false;}
  })});
  const feedback = h('p',{class:'hint',role:'status',text:plan?'Fiche enregistrée le '+dt(plan.updatedAt):'Fiche privée · Une sortie par compte'});
  const reset = h('button',{class:'btn btn--ghost',type:'button',text:'Effacer la fiche',hidden:!plan});
  const save = h('button',{class:'btn btn--ember',type:'submit',text:'Enregistrer'});
  const copy = h('button',{type:'button',class:'btn',text:'Copier pour le groupe'});
  const form = h('form',{class:'card stack coach'},
    h('h1',{text:'Ma sortie de groupe'}),
    h('div',{class:'grid2'},label('Jour',day),label('Départ du foyer',start),label('Durée en minutes',duration),label('Participants',size),label('Activité',activity),label('Parcours envisagé',trail)),
    label('Objectif de la séance',goal),note,
    h('div',{class:'row'},check,h('a',{href:'/conditions',target:'_blank',rel:'noopener',text:'Bulletin complet ↗'})),
    summary,feedback,h('div',{class:'row'},save,copy,reset));
  const options = id => {
    const kind = activity.value==='raquettes'?'raquette':'ski';
    trail.replaceChildren(h('option',{value:'',text:'À choisir sur place'}),...live.trails.filter(t=>t.kind===kind).map(t=>h('option',{value:t.id,text:t.num+' · '+t.name,selected:t.id===id})));
  };
  function preview() {
    const state=access(live,Date.now()+offset,!navigator.onLine);
    const t=state.trails.find(t=>t.id===trail.value);
    const b=live.bulletin, facts=live.settings.facts;
    const valid=day.value===today()&&state.current&&!state.closed&&parisDay(Date.parse(live.serverTime))===today();
    const nOpen=state.trails.filter(row=>row.kind===(activity.value==='raquettes'?'raquette':'ski')&&row.accessible).length;
    const open=valid&&t?.accessible;
    const end=start.valueAsNumber/60000+duration.valueAsNumber;
    const ski=activity.value!=='raquettes';
    const limit=ski&&(outsideSkiHours(day.value,start.value,duration.valueAsNumber,facts)||day.value===today()&&state.period==='after');
    note.textContent = ski&&exceptionFor(day.value)?'Ski fermé · pistes non sécurisées. Foyer et refuge fermés.':
      state.closed&&day.value===today()?'Domaine fermé.':
      limit ? 'Ski hors horaires. Prévoyez la séance entre '+facts.opening+' et '+facts.closing+'.' :
      !valid ? (day.value!==today() ? 'Vérifiez les ouvertures le jour de la sortie.' : 'Bulletin à actualiser. Vérifiez les conditions avant de partir.') : !t ? (nOpen===1?'Une ouverture confirmée aujourd’hui.':nOpen+' ouvertures confirmées aujourd’hui.') :
      open ? 'Ouverture confirmée au dernier bulletin'+(b?' · '+dt(b.checked):'') : 'Ouverture non confirmée. Choisissez un autre parcours ou consultez le foyer.';
    note.classList.toggle('alert',limit || !!t && valid && !open);
    const finish = Number.isFinite(end) && end<1440 ? String(Math.floor(end/60)).padStart(2,'0')+'h'+String(end%60).padStart(2,'0') : 'à préciser';
    summary.textContent = [activities[activity.value]+' au Barioz · '+day.value.split('-').reverse().join('/'),
      'Rendez-vous au foyer à '+start.value.replace(':','h')+' · Fin prévue à '+finish,
      size.value+' participant'+(size.value==='1'?'':'s'),goal.value.trim(),
      t && !limit && open ? 'Parcours prévu · '+t.name : 'Parcours à confirmer sur place',
      location.origin+'/conditions'].filter(Boolean).join('\n');
    copy.disabled=limit || end>=1440 || day.value===today()&&(state.closed||!!t&&!open);
  }
  options(plan?.trail); preview();
  activity.addEventListener('change',()=>{options('');preview()});
  form.addEventListener('input',()=>{feedback.textContent='Modifications non enregistrées';preview()});
  copy.addEventListener('click',guard(async()=>{
    preview();
    if (!form.reportValidity() || copy.disabled) return;
    await navigator.clipboard.writeText(summary.textContent);
    toast('Résumé copié');
  }));
  form.addEventListener('submit',guard(async e=>{
    e.preventDefault();
    const body=Object.fromEntries(new FormData(form));
    const submitted=JSON.stringify(body);
    body.count=Number(body.count);body.minutes=Number(body.minutes);
    save.disabled=true;
    try {
      const result=await api('PUT','/coach',body);
      if (JSON.stringify(Object.fromEntries(new FormData(form)))===submitted) feedback.textContent='Fiche enregistrée le '+dt(result.plan.updatedAt);
      reset.hidden=false;
    }finally{save.disabled=false}
  }));
  reset.addEventListener('click',guard(async()=>{
    if(!confirm('Effacer votre fiche de sortie ?'))return;
    await api('DELETE','/coach');await render();
  }));
  const next=()=>{if(!form.isConnected)return;preview();setTimeout(next,60010-(Date.now()+offset)%60000)};
  setTimeout(next,60010-(Date.now()+offset)%60000);
  return form;
}

// ---------------- structure ----------------
const TABS = [
  { id: 'today', label: 'Aujourd’hui', show: () => ['conditions.season', 'conditions.snowFoyer', 'conditions.snowRefuge', 'conditions.measures', 'conditions.avalanche', 'conditions.message', 'trails.status', 'trails.groomed'].some(can), view: todayView },
  { id:'coach',label:'Coach',show:()=>can('coach.plan') && !readOnly(),view:coachView },
  { id: 'events', label: 'Événements', show: () => can('events.edit'), view: eventsView },
  { id: 'tarifs', label: 'Tarifs', show: () => can('tarifs.edit'), view: tarifsView },
  { id: 'settings', label: 'Infos du site', show: () => can('settings.edit'), view: settingsView },
  { id: 'team', label: 'Équipe & droits', show: () => can('users.manage'), view: teamView },
  { id: 'audit', label: 'Journal', show: () => can('audit.read'), view: auditView },
];

// Compte visiteur : tout est visible, rien n'est cliquable (le serveur refuse de toute façon toute écriture).
function lockAll(root) {
  root.querySelectorAll('input, select, textarea, button').forEach((el) => { el.disabled = true; });
  root.querySelectorAll('form').forEach((f) => f.addEventListener('submit', (e) => e.preventDefault(), true));
}

async function render() {
  const tabs = TABS.filter((t) => t.show());
  if (!tabs.find((t) => t.id === tab)) tab = tabs[0]?.id;
  document.body.classList.toggle('ro', readOnly());
  const bar = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Sections de l’espace équipe' }, ...tabs.map((t) => h('button', { role: 'tab', id: `tab-${t.id}`, 'aria-controls': 'tab-content', 'aria-selected': String(t.id === tab), tabindex: t.id === tab ? '0' : '-1', text: t.label, onclick: () => { tab = t.id; render(); } })));
  bar.addEventListener('keydown', (e) => {
    const keys = { ArrowRight: 1, ArrowLeft: -1, Home: 'first', End: 'last' };
    if (!(e.key in keys)) return;
    e.preventDefault();
    const i = tabs.findIndex((t) => t.id === tab);
    const j = keys[e.key] === 'first' ? 0 : keys[e.key] === 'last' ? tabs.length - 1 : (i + keys[e.key] + tabs.length) % tabs.length;
    tab = tabs[j].id; render().then(() => document.getElementById(`tab-${tab}`)?.focus());
  });
  const content = h('div', { id: 'tab-content', role: tabs.length>1?'tabpanel':null, 'aria-labelledby': tabs.length>1 && tab ? `tab-${tab}` : null });
  const top = h('div', { class: 'adm-top' },
    h('a', { class: 'brand', href: '/' }, h('img',{src:'/assets/img/logo.png',alt:'Espace Nordique du Barioz',width:406,height:168}),h('small', { text: 'Espace équipe' })),
    h('div', { class: 'adm-top__who' }, h('b', { text: me.user?.name }), `${me.user?.roleLabel} · `, h('a', { href: '#', text: 'Se déconnecter', onclick: guard(async (e) => { e.preventDefault(); await api('POST', '/logout'); me = null; await boot(); }) })));
  const demo = readOnly() ? h('p', { class: 'notice demo', role: 'status', text: 'Démonstration en lecture seule · comptes fictifs, journal, brouillons et accès automatiques masqués.' }) : null;
  const nav = !tabs.length ? h('p', { class: 'notice', text: 'Votre rôle n’a encore aucune autorisation. Demandez à un administrateur.' }) : tabs.length > 1 ? bar : null;
  const info = pub.mode === 'official-source' && tab==='today' ? h('p', {class:'notice', text:'Saisies internes. Le site public reprend le bulletin officiel toutes les 30 min.'}) : null;
  app.replaceChildren(...[top, demo, info, nav, content].filter(Boolean));
  const t = tabs.find((x) => x.id === tab);
  if (t) { try { content.replaceChildren(await t.view()); } catch (e) { content.replaceChildren(h('p', { class: 'notice alert', text: e.message })); } }
  if (readOnly()) lockAll(content);
}

// Hors ligne : on le dit tout de suite (en station, le réseau tombe souvent) ; les boutons gardent leur retour arrière en cas d'échec.
function netBanner() {
  const on = () => { document.querySelector('.offline')?.remove(); if (!navigator.onLine) document.body.append(h('div', { class: 'offline', role: 'status', text: 'Pas de connexion : vos modifications ne partiront pas tant que le réseau n’est pas revenu.' })); };
  addEventListener('online', () => { on(); toast('Connexion rétablie'); });
  addEventListener('offline', on);
  on();
}
netBanner();

async function refresh() {
  pub = await loadPub();
  await render();
}

async function boot() {
  me = await api('GET', '/me');
  if (!me.user) { loginView(); return; }
  pub = await loadPub();
  await render();
}
boot().catch(() => {
  app.replaceChildren(h('p',{class:'notice alert',role:'alert',text:'L’espace équipe ne répond pas. Vérifiez votre connexion.'}),
    h('a',{class:'btn',href:'/admin',text:'Réessayer'}),h('a',{class:'btn btn--ghost',href:'/',text:'Retour au site'}));
});

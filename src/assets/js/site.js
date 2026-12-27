import {access,parisDay,noticeFor,trailBadge,exceptionFor} from './access.js';
// Site public : charge /api/public et remplit les blocs [data-*]. Aucun innerHTML avec des données.
const TZ = 'Europe/Paris';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'style') { for (const d of String(v).split(';')) { const i = d.indexOf(':'); if (i > 0) el.style.setProperty(d.slice(0, i).trim(), d.slice(i + 1).trim()); } }
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null) el.append(kid.nodeType ? kid : document.createTextNode(kid));
  return el;
}

const fmtDay = (d) => new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const fmtTime = (d) => new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(d).replace(':', ' h ');
function when(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  const now = new Date();
  const dayDiff = Math.round((new Date(fmtDay(now).split('/').reverse().join('-')) - new Date(fmtDay(d).split('/').reverse().join('-'))) / 864e5);
  if (dayDiff === 0) return `aujourd’hui à ${fmtTime(d)}`;
  if (dayDiff === 1) return `hier à ${fmtTime(d)}`;
  return `${new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d)} à ${fmtTime(d)}`;
}
const n = (v, unit = '') => (v == null ? '—' : `${String(v).replace('.', ',')}${unit}`);

// ----- menu mobile, menu « Découvrir », en-tête qui se pose au défilement -----
for(const link of $$('.dock a')) if(link.pathname===location.pathname) link.setAttribute('aria-current','page');
const btn = $('[data-menu-btn]');
const nav = $('[data-nav-root]');
if (btn && nav) {
  btn.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    btn.setAttribute('aria-expanded', String(open));
  });
}
const moreBtn = $('[data-more-btn]');
const morePanel = $('[data-more-panel]');
function closeMenu() {
  nav?.classList.remove('open');
  btn?.setAttribute('aria-expanded','false');
  closeMore();
}
document.addEventListener('click',e=>{
  if (!e.target.closest('[data-header]') || e.target.closest('[data-header] a')) closeMenu();
});
document.addEventListener('focusin',e=>{
  if (!e.target.closest('[data-header]')) closeMenu();
  else if (!e.target.closest('.nav__more')) closeMore();
});
const closeMore = () => { morePanel?.classList.remove('open'); moreBtn?.setAttribute('aria-expanded', 'false'); };
if (moreBtn && morePanel) {
  moreBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = morePanel.classList.toggle('open');
    moreBtn.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', (e) => { if (!morePanel.contains(e.target)) closeMore(); });
}
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (morePanel?.classList.contains('open')) { closeMore(); moreBtn.focus(); }
  else if (nav?.classList.contains('open')) { nav.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); btn.focus(); }
});
// Un changement de largeur peut être livré après le premier appui au clavier.
// Replier seulement la navigation de la disposition que l’on vient de quitter.
matchMedia('(max-width:1040px)').addEventListener('change',({matches})=>{
  if(matches)closeMore();
  else{
    nav?.classList.remove('open');
    btn?.setAttribute('aria-expanded','false');
  }
});
const header = $('[data-header]');
if (header) {
  const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 8);
  onScroll();
  addEventListener('scroll', onScroll, { passive: true });
}

// ----- vidéo (chargée au clic, sans cookie tiers avant) -----
$$('[data-video]').forEach((box) => {
  const b = $('button', box);
  b?.addEventListener('click', () => {
    const id = box.dataset.video;
    const f = h('iframe', { src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?rel=0&autoplay=1`, title: 'Vidéo de présentation des soirées', allow: 'autoplay; encrypted-media; picture-in-picture', allowfullscreen: true, loading: 'lazy' });
    box.replaceChildren(f);
  });
});

const CACHE_KEY = 'bz:public:v4';
const english = document.documentElement.lang === 'en';
const official = 'https://espacenordiquedubarioz.fr/';
const say = (fr,en) => english ? en : fr;
const warning = $('[data-warning]');
const retry = $('[data-retry]');
const updateLabel = $('[data-snapshot]');
let snapshot, offset=0, staleAt=null, mounted=false, pending=false, due=0, signature='';
const now = () => Date.now()+offset;
function showHoliday() {
  const date=parisDay(now());
  const holiday=noticeFor(date);
  const closed=exceptionFor(date);
  for(const node of $$('[data-bind="hours"],[data-bind="refugeHours"]')){
    if(!node.dataset.original)node.dataset.original=node.textContent;
    node.textContent=closed?say('Fermé aujourd’hui','Closed today'):snapshot?.settings?.[node.dataset.bind]||node.dataset.original;
  }
  const el=$('[data-holiday]');
  if (!el) return;
  el.hidden=!holiday;
  if (!holiday) return;
  const day=new Intl.DateTimeFormat(english?'en-GB':'fr-FR',{day:'numeric',month:'long',year:'numeric',timeZone:TZ}).format(new Date(holiday.from+'T12:00Z'));
  const label=english?day:day.replace(/^1 /,'1er ');
  el.replaceChildren(h('a',{href:holiday.source,text:label}),' · ',
    say('Foyer et refuge fermés. Pistes de ski non sécurisées.','Nordic centre and hut closed. Ski trails are not secured.'));
}
function availability(failed) {
  for(const el of $$('[data-fallback]'))el.hidden=!!snapshot;
  if(!warning)return;
  warning.hidden=!failed;
  const stamp=staleAt?new Date(staleAt).toLocaleString(english?'en-GB':'fr-FR',{timeZone:TZ,dateStyle:'short',timeStyle:'short'}):'';
  const issue=navigator.onLine?say('Service indisponible. ','Service unavailable. '):say('Hors connexion. ','Offline. ');
  updateLabel.textContent=issue+(stamp?say('Copie du ','Saved on ')+stamp+say(' · Ouvertures à vérifier.',' · Check conditions before travelling.'):say('Données indisponibles. Consultez le domaine.','Check with the Nordic centre.'));
  retry.disabled=false;
}
function stateKey() {
  const {date,period,current}=access(snapshot,now(),!!staleAt);
  return [date,period,current,!!staleAt,now()-snapshot.bulletin?.lineAt>=3600000].join('/');
}
async function practicalData(){
  try{
    const response=await fetch('/api/public?practical=1',{signal:AbortSignal.timeout(3500),cache:'no-store'});
    if(!response.ok)return;
    const data=await response.json();
    if(!pending||snapshot||!navigator.onLine||!data.settings?.facts)return;
    snapshot=data;
    offset=Date.parse(data.serverTime)-Date.now()||0;
    render();
  }catch{ /* La requête principale assure le message d’erreur et le nouvel essai. */ }
}
async function refresh(){
  if(pending)return;
  pending=true;
  const partial=!snapshot&&$('[data-budget],[data-directions],.page-refuge,.page-evenements,.page-soirees')?
    setTimeout(practicalData,1200):null;
  if(retry)retry.disabled=true;
  try {
    const r=await fetch('/api/public',{signal:AbortSignal.timeout(8500),cache:'no-store'});
    if(!r.ok)throw Error('HTTP '+r.status);
    const data=await r.json();
    if(!navigator.onLine)throw Error('Offline');
    if(!data.settings?.facts||!data.trails||!data.tarifs)throw Error('Données incomplètes');
    offset=Date.parse(data.serverTime)-Date.now()||0;
    snapshot=data;
    staleAt=null;
    try{localStorage.removeItem('bz:public:v3');localStorage.setItem(CACHE_KEY,JSON.stringify({at:now(),data}));}catch{}
    due=Math.max(now()+30000,data.bulletin?.nextCheck+1000||now()+300000);
  }catch{
    let copy;
    try{copy=JSON.parse(localStorage.getItem(CACHE_KEY));}catch{}
    if(!snapshot&&copy?.data?.settings?.facts&&copy.at<=Date.now()+60000)snapshot=copy.data;
    staleAt=snapshot?(copy?.at||Date.parse(snapshot.serverTime)||Date.now()):null;
    due=now()+60000;
  }finally{clearTimeout(partial);pending=false}
  showHoliday();
  if(snapshot)render();
  else{
    availability(true);
    for(const node of $$('[data-card-title],[data-groomed],[data-status-text],[data-en-status]'))
      node.textContent=say('Bulletin indisponible','Snow report unavailable');
    for(const node of $$('[data-card-foot]'))node.textContent='Vérifiez les conditions auprès du domaine.';
    document.body.classList.remove('loading-data');
  }
}
function tick(){
  if(document.hidden)return;
  if(!snapshot)showHoliday();
  if(snapshot&&signature!==stateKey())render();
  if(now()>=due&&navigator.onLine)refresh();
}
function minute(){
  tick();
  setTimeout(minute,60010-now()%60000);
}
if(retry)retry.onclick=refresh;
addEventListener('offline',()=>{
  staleAt=Date.parse(snapshot?.serverTime)||Date.now();
  if(snapshot)render();
});
addEventListener('online',refresh);
addEventListener('pageshow',tick);
document.addEventListener('visibilitychange',tick);
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});

// ----- aperçu agrandi (image ou carte) -----
function lightbox(src, alt) {
  const dlg = h('dialog', { class: 'lightbox', 'aria-label': alt });
  const close = h('button', { type: 'button', class: 'lightbox__x', 'aria-label': 'Fermer', text: '✕' });
  close.addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  const opener = $('.plan__zoom')||document.activeElement;
  dlg.addEventListener('close', () => { dlg.remove(); opener?.focus({preventScroll:true}); });
  const picture = h('img', {src,alt});
  dlg.append(close);
  {
    const imageBox = h('div',{class:'map-canvas'},picture);
    const pin = $('.plan__zoom .locator:not([hidden])');
    if(pin) imageBox.append(pin.cloneNode(true));
    const viewport = h('div',{class:'plan-window',tabindex:'0',role:'region','aria-label':'Plan défilant'},imageBox);
    const levels = ['fit','double','detail'];
    let level = 0;
    const less = h('button',{type:'button','aria-label':'Réduire',text:'−',disabled:true});
    const more = h('button',{type:'button','aria-label':'Agrandir',text:'+'});
    const scale = h('output', {text:'Vue entière'});
    const change = step => {
      const x = (viewport.scrollLeft + viewport.clientWidth/2)/viewport.scrollWidth;
      const y = (viewport.scrollTop + viewport.clientHeight/2)/viewport.scrollHeight;
      level = Math.min(2,Math.max(0,level+step));
      viewport.dataset.scale = levels[level];
      scale.textContent = ['Vue entière','Zoom ×2','Zoom ×4'][level];
      less.disabled = level === 0;
      more.disabled = level === 2;
      viewport.scrollLeft = x*viewport.scrollWidth - viewport.clientWidth/2;
      viewport.scrollTop = y*viewport.scrollHeight - viewport.clientHeight/2;
    };
    less.addEventListener('click',()=>change(-1));
    more.addEventListener('click',()=>change(1));
    dlg.append(viewport,h('div',{class:'zoom-controls'},less,scale,more));
  }
  document.body.append(dlg);
  if (typeof dlg.showModal === 'function') dlg.showModal(); else window.open(src, '_blank', 'noopener');
}

// La photo déjà chargée reste figée pendant l'inspection.
function inspectCamera(img, onClose) {
  const parent = img.parentNode;
  const dialog = h('dialog', { class: 'lightbox camera-view', 'aria-label': img.alt });
  function button(text,label,action) {
    const control=h('button',{type:'button',text,'aria-label':label,title:label,onclick:action});
    // Certains navigateurs suppriment le premier clic après un geste à deux doigts.
    control.addEventListener('touchend', e=>{
      if(!e.cancelable || e.touches.length || e.changedTouches.length!==1)return;
      e.preventDefault();
      const finger=e.changedTouches[0];
      if(document.elementFromPoint(finger.clientX,finger.clientY)===control)control.click();
    },{passive:false});
    return control;
  }
  const close = button('✕','Fermer',()=>dialog.close());
  const stage = h('div', {class:'camera-stage', tabindex:0, role:'region', 'aria-label':'Image. Zoom avec plus et moins, déplacement avec les flèches.'}, img);
  const less = button('−','Réduire',()=>zoom(scale/1.5));
  const more = button('+','Agrandir',()=>zoom(scale*1.5));
  const reset = button('100 %','Revenir à la vue entière',()=>zoom(1));
  const status = h('output', {class:'sr'});
  const controls = h('div',{class:'camera-tools'},less,reset,more,status);
  const tip=h('span',{class:'camera-tip',text:'Pincez pour zoomer · Glissez pour explorer'});
  dialog.append(h('div',{class:'camera-head'},h('strong',{text:'Crêt du Poulet'}),close),stage,h('div',{},tip,controls));
  document.body.append(dialog);
  let scale=1, x=0, y=0;
  const pointers = new Map();
  const clamp = (n,limit) => Math.max(-limit,Math.min(limit,n));
  function draw(){
    const w=stage.clientWidth, height=stage.clientHeight;
    const fit=Math.min(w/img.naturalWidth,height/img.naturalHeight);
    x=clamp(x,Math.max(0,(img.naturalWidth*fit*scale-w)/2));
    y=clamp(y,Math.max(0,(img.naturalHeight*fit*scale-height)/2));
    img.style.transform='translate('+x+'px,'+y+'px) scale('+scale+')';
    stage.classList.toggle('magnified',scale>1);
    less.disabled=scale<=1;
    more.disabled=scale>=10;
    const label=Math.round(scale*100)+' %';
    if(reset.textContent!==label) reset.textContent=status.textContent=label;
  }
  // Conserver le point situé sous les doigts ou la souris.
  function zoom(value, anchor={x:0,y:0}, target=anchor) {
    const next=Math.max(1,Math.min(10,value));
    x=target.x+(x-anchor.x)*next/scale;
    y=target.y+(y-anchor.y)*next/scale;
    scale=next;
    draw();
  }
  function point(e){
    const r=stage.getBoundingClientRect();
    return {x:e.clientX-r.left-r.width/2,y:e.clientY-r.top-r.height/2};
  }
  function gesture(){
    const [a,b=a]=pointers.values();
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)};
  }
  stage.onpointerdown=e=>{
    if(e.button!==0 || pointers.size>=2)return;
    stage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,point(e));
  };
  stage.onpointermove=e=>{
    if(!pointers.has(e.pointerId))return;
    const before=gesture();
    pointers.set(e.pointerId,point(e));
    const after=gesture();
    zoom(before.d>0?scale*after.d/before.d:scale,before,after);
  };
  stage.onlostpointercapture=stage.onpointercancel=stage.onpointerup=e=>pointers.delete(e.pointerId);
  stage.ondblclick=e=>zoom(scale>1?1:2.5,point(e));
  stage.addEventListener('wheel',e=>{
    e.preventDefault();
    zoom(scale*Math.exp(-e.deltaY*(e.deltaMode===0?0.002:0.05)),point(e));
  },{passive:false});
  dialog.onkeydown=e=>{
    const actions={
      '+':()=>zoom(scale*1.5),'=':()=>zoom(scale*1.5),'-':()=>zoom(scale/1.5),'0':()=>zoom(1),
      ArrowLeft:()=>{x+=60},ArrowRight:()=>{x-=60},ArrowUp:()=>{y+=60},ArrowDown:()=>{y-=60}
    };
    if(e.ctrlKey||e.metaKey||!Object.hasOwn(actions,e.key))return;
    e.preventDefault();actions[e.key]();draw();
  };
  const observer=new ResizeObserver(draw);
  dialog.onclose=()=>{
    observer.disconnect();
    img.style.removeProperty('transform');
    parent.prepend(img);
    dialog.remove();
    onClose();
  };
  dialog.showModal();
  observer.observe(stage);
  draw();
}

// ----- webcam intégrée -----
function mountWebcam(root, s) {
  if (!s.webcamUrl) { root.hidden = true; return; }
  const src = () => `${s.webcamUrl}${s.webcamUrl.includes('?') ? '&' : '?'}t=${Date.now()}`;
  const img = h('img', { alt: 'Webcam du Crêt du Poulet', decoding: 'async', width: '1280', height: '720' });
  const frame = h('button', { type: 'button', class: 'webcam__frame', 'aria-label': 'Agrandir la webcam', 'aria-haspopup':'dialog', disabled:true }, img);
  const stamp = h('span', { class: 'webcam__stamp', title:'Heure de prise de vue inconnue' });
  const miss = h('div', { class: 'webcam__miss', hidden: true },
    h('strong', { text: 'Webcam momentanément indisponible' }),
    h('span', { text: 'L’image est fournie par un service extérieur. Réessayez dans quelques instants.' }));
  let inspecting = false;
  const enlarge = h('button', { type:'button', class:'btn sm', 'aria-haspopup':'dialog', text:'Agrandir', hidden:true });
  const refreshBtn = h('button', { type: 'button', class: 'btn btn--ghost sm', text: 'Actualiser' });
  const load = () => { if (!inspecting) img.src = src(); };
  img.addEventListener('load', () => {
    miss.hidden = true; frame.disabled = frame.hidden = enlarge.hidden = false;
    stamp.textContent = `Image chargée à ${fmtTime(new Date())} · Heure de prise de vue inconnue`;
  });
  img.addEventListener('error', () => { frame.hidden = enlarge.hidden = true; miss.hidden = false; stamp.textContent = ''; });
  function openCamera() {
    if(inspecting || !img.naturalWidth)return;
    inspecting = true;
    inspectCamera(img,()=>{ inspecting=false; if(visible && !document.hidden)load(); });
  }
  frame.addEventListener('click',openCamera);
  enlarge.addEventListener('click',openCamera);
  refreshBtn.addEventListener('click', load);
  root.classList.add('webcam');
  root.replaceChildren(frame, miss, h('div', { class: 'webcam__bar' }, stamp, h('span', { class: 'webcam__acts' }, refreshBtn, enlarge)));
  // on ne charge (et ne rafraîchit) la webcam que si elle est à l'écran : moins de données sur réseau lent
  let visible = false; let started = false;
  const tick = () => { if (visible && !document.hidden) load(); };
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => { visible = entries.some((x) => x.isIntersecting); if (visible && !started) { started = true; load(); } else if (visible) tick(); }, { rootMargin: '200px' }).observe(root);
  } else { visible = true; started = true; load(); }
  setInterval(tick, 60000);
  document.addEventListener('visibilitychange', tick);
}

// ----- plan des pistes (image) : clic = agrandir ; PDF conservé en boutons -----
function mountPlan(root, s) {
  if (!s.planPistesImage) { root.hidden = true; return; }
  const local = /^\/assets\/img\/photos\/plan-pistes\.jpe?g$/.test(s.planPistesImage);
  const img = h('img', { src: s.planPistesImage, alt: 'Plan des pistes de ski de fond et des itinéraires raquette du Barioz', loading: 'lazy', decoding: 'async',
    srcset: local ? '/assets/img/photos/plan-pistes-800.webp 800w, /assets/img/photos/plan-pistes-1400.webp 1400w, /assets/img/photos/plan-pistes-2000.webp 2000w' : null,
    sizes: local ? '(min-width: 1240px) 1160px, 100vw' : null });
  const zoom = h('button', { type: 'button', class: 'plan__zoom', 'aria-label': 'Agrandir le plan des pistes' }, img);
  zoom.addEventListener('click', () => lightbox(local ? '/assets/img/photos/plan-pistes-2000.webp' : img.src, img.alt));
  img.addEventListener('error', () => { root.replaceChildren(h('p', { class: 'muted', text: 'L’aperçu du plan est indisponible : utilisez le bouton de téléchargement (PDF) ci-dessous.' })); });
  root.replaceChildren(zoom);
}

// ----- carte intégrée (OpenStreetMap) : un repère à la fois, on bascule entre foyer / refuge / Crêt du Poulet -----
function mountMap(root, s) {
  const pt = (label, lat, lng) => (Number.isFinite(parseFloat(lat)) && Number.isFinite(parseFloat(lng)) ? { label, lat: parseFloat(lat), lng: parseFloat(lng) } : null);
  const points = [pt('Foyer', s.lat, s.lng), pt('Refuge', s.latRefuge, s.lngRefuge), pt('Crêt du Poulet', s.latCret, s.lngCret)].filter(Boolean);
  if (!points.length) { root.hidden = true; return; }
  const iframe = h('iframe', { title: 'Carte : localisation sur le domaine du Barioz', loading: 'lazy', referrerpolicy: 'no-referrer' });
  const credit = h('p', { class: 'legend' });
  const chips = h('div', { class: 'map__tabs', role: 'group', 'aria-label': 'Lieu affiché sur la carte' });
  const show = (i) => {
    const p = points[i];
    const dx = 0.02; const dy = 0.012;
    const bbox = [p.lng - dx, p.lat - dy, p.lng + dx, p.lat + dy].map((v) => v.toFixed(5)).join('%2C');
    iframe.src = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${p.lat.toFixed(6)}%2C${p.lng.toFixed(6)}`;
    credit.replaceChildren('© ', h('a', { href: `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=16/${p.lat}/${p.lng}`, rel: 'noopener', text: 'Contributeurs OpenStreetMap' }), ` · repère : ${p.label}. `,
      p.label!=='Foyer'? 'Accès à pied ou à ski selon les itinéraires autorisés.' : h('a', { href: `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`, rel: 'noopener', text: 'Itinéraire' }));
    [...chips.children].forEach((c, j) => c.setAttribute('aria-pressed', String(j === i)));
  };
  points.forEach((p, i) => chips.append(h('button', { type: 'button', class: 'chip-btn', text: p.label, 'aria-pressed': 'false', onclick: () => show(i) })));
  root.replaceChildren(...(points.length > 1 ? [chips] : []), iframe, credit);
  show(0);
}

const stat = (v, unit, label, src) => h('div', { class: 'stat' },
  h('div', { class: 'stat__v' }, n(v), v == null ? null : h('small', { text: unit })),
  h('div', { class: 'stat__l', text: label }),
  src === 'meteo' ? h('div', { class: 'stat__src', text: 'estimation météo' }) : src === 'old' ? h('div', { class: 'stat__src', text: 'ancienne mesure' }) : null);

function render() {
  signature=stateKey();
  showHoliday();
  const data=structuredClone(snapshot);
  const { conditions: c, tarifs, settings: s, snowStates } = data;
  const {date,period,current,exception,trails,closed:shut,unavailable}=access(data,now(),!!staleAt);
  const events=data.events.filter(e=>(e.dateEnd||e.date)>=date);
  if(staleAt && now()-staleAt>7*86400000)tarifs.tables=[];
  availability(unavailable);
  const old=$('[data-price-age]');
  if(old){
    old.hidden=!staleAt&&!tarifs.modifiedAt;
    old.textContent=staleAt?'Copie du '+fmtDay(staleAt)+' à '+fmtTime(staleAt)+(now()-staleAt>7*86400000?' · Tarifs expirés.':' · Prix indicatifs.'):tarifs.modifiedAt?'Grille modifiée le '+fmtDay(new Date(tarifs.modifiedAt)):'';
  }
  document.body.classList.remove('loading-data');

  const b = data.bulletin;
  const facts = s.facts;
  const showTime = value => value.replace(/^0(?=[1-9])/,'').replace(':00',' h').replace(':',' h ');
  const opening=showTime(facts.opening), closing=showTime(facts.closing);
  for(const node of $$('[data-fact]')){
    const key=node.dataset.fact;
    const value=facts[key];
    if(value===undefined)continue;
    node.textContent=/^\d{2}:\d{2}$/.test(value)?showTime(value):
      /^\d{4}-\d{2}-\d{2}$/.test(value)?fmtDay(new Date(value+'T12:00Z')):
      typeof value==='number'?value.toLocaleString('fr-FR'):value;
  }
  for(const link of $$('[data-mail]'))link.href='mailto:'+facts.email;

  if(!current){
    if(b){ b.current=false; b.damage=null; }
    if(!b||b.date!==date||staleAt)c.message='';
    Object.assign(c,{season:'waiting',snowFoyer:null,snowRefuge:null,airTemp:null,snowTemp:null,humidity:null,avalancheRisk:null,snowStates:[],lastGroomedAt:null});
  }
  if(staleAt || (b&&(!b.lineAt || now()-b.lineAt>=3600000))) {
    s.phone='';s.temporaryPhone=false;
  }
  for(const link of $$('[data-product]')){
    link.hidden=!s.forfaitsUrl;
    if(s.forfaitsUrl)link.href=s.forfaitsUrl;
  }
  for(const a of $$('[data-subject]'))a.href='mailto:'+facts.email+'?subject='+encodeURIComponent(a.dataset.subject);
  const dtReport = value => new Intl.DateTimeFormat('fr-FR',{timeZone:TZ,day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(value));
  const stamp = b && !staleAt ? fmtTime(new Date(b.checked)) : '';
  const detail = b ? [b.date && 'Bulletin officiel du '+b.date.split('-').reverse().join('/'), staleAt ? 'Hors connexion' : b.error ? 'Échec de lecture à '+stamp : 'Consultation automatique à '+stamp].filter(Boolean).join(' · ') : '';

  // textes / liens liés aux réglages
  $$('[data-bind]').forEach((el) => { if (s[el.dataset.bind]&&!(exception&&['hours','refugeHours'].includes(el.dataset.bind))) el.textContent = String(s[el.dataset.bind]).replace(/(\d)h(\d*)/g,(_,n,m)=>n+' h'+(m?' '+m:'')); });
  $$('[data-temporary]').forEach(node=>node.hidden=!s.temporaryPhone);
  for(const node of $$('[data-bind="phone"]'))node.textContent=s.phone||say('Vérifier le numéro','Check phone number');
  for(const el of $$('[data-bind-tel]')){
    el.href=s.phone?'tel:'+s.phone.replace(/[^\d+]/g,''):official;
    if(!el.querySelector('[data-bind]'))el.lastChild.textContent=s.phone?say('Appeler le foyer','Call the centre'):say('Contact du foyer','Check contact');
  }
  $$('[data-bind-href]').forEach((el) => { if (s[el.dataset.bindHref]) el.href = s[el.dataset.bindHref]; });
  $$('[data-video]').forEach((el) => { if (s.youtubeId) el.dataset.video = s.youtubeId; });
  if(!mounted)$$('[data-webcam]').forEach((el) => mountWebcam(el, s));
  if(!mounted)$$('[data-plan]').forEach((el) => mountPlan(el, s));
  if(!mounted)$$('[data-map]').forEach((el) => mountMap(el, s));

  const ski = trails.filter((t) => t.kind === 'ski');
  const raq = trails.filter((t) => t.kind === 'raquette');
  const openSki = ski.filter((t) => t.status === 'open').length;
  const openRaq = raq.filter((t) => t.status === 'open').length;
  const waiting = !current;
  const restricted=exception?.ski===false;
  const skiAccess = restricted?'Ski fermé · pistes non sécurisées':shut ? 'Domaine fermé' : unavailable ? 'Bulletin indisponible' :
    period==='after' ? 'Ski fermé pour le damage' :
    period==='before' ? 'Ski fermé · reprise à '+opening+' sous réserve' :
    waiting ? 'En attente du bulletin du jour' :
    openSki ? 'Ski ouvert jusqu’à '+closing : 'Ski · aucune ouverture confirmée';
  const tone = restricted?'closed':unavailable ? '' : shut || period!=='day' ? 'closed' : openSki ? 'open' : 'partial';
  const seasonLabel = skiAccess;
  const raqLabel = shut ? 'Domaine fermé' : unavailable || waiting ? 'Raquettes à confirmer' :
    openRaq+' itinéraire'+(openRaq===1?'':'s')+' raquettes annoncé'+(openRaq===1?'':'s')+' ouvert'+(openRaq===1?'':'s');
  const bar = $('[data-status-bar]');
  if(bar){
    $('[data-status-dot]',bar).className='dot '+tone;
    $('[data-status-text]',bar).textContent=skiAccess;
  }
  for(const node of $$('[data-access-now]')){
    node.replaceChildren(h('strong',{text:skiAccess}),h('span',{text:shut?'':raqLabel}));
    node.dataset.tone=tone;
  }
  if(english){
    const status=restricted?'Ski trails closed · not secured':shut?'Area closed':unavailable?'Report unavailable':
      waiting?'Waiting for today’s report':period!=='day'?'Ski trails closed for grooming':openSki?'Skiing open until '+facts.closing:'No skiing confirmed';
    $('[data-status-text]').textContent=status;
    $('[data-en-status]').textContent=status+(current&&!shut?' · '+openRaq+' snowshoe routes listed open.':'');
  }
  for(const el of $$('[data-message]')){
    const msg=c.message?.trim()||'';
    el.hidden=!msg;
    el.classList.toggle('alert',c.messageLevel==='alert');
    if(!msg)continue;
    const label=english?(/faible enneigement/i.test(msg)?'Low snow cover. ':
      /fermeture|ferm[ée]|interdi|non s[ée]curis/i.test(msg)?'Access restrictions reported. Check with the centre before setting out. ':
      'Check the local warning before setting out. '):'';
    const maxLength=$('[data-cond-card]')?70:82;
    const short=msg.length>maxLength&&!fullPage()?msg.slice(0,maxLength).replace(/\s+\S*$/,'')+'…':msg;
    el.replaceChildren(label,h('span',{lang:'fr',text:short}));
    if(!fullPage())el.append(' ',h('a',{href:'/conditions#note',text:say('Lire la note','Full note (FR)')}));
  }
  function fullPage(){return !!$('[data-conditions]')}
  // carte conditions (accueil)
  const card = $('[data-cond-card]');
  if (card) {
    $('[data-card-title]', card).textContent = seasonLabel;
    $('[data-card-dot]', card).className = `dot ${tone}`;
    const grid = $('[data-card-grid]', card);
    if (c.season === 'closed' || c.season === 'waiting') grid.replaceChildren();
    else grid.replaceChildren(
      stat(openSki, '/'+ski.length, 'Ski · bilan du jour'),
      stat(openRaq, '/'+raq.length, 'Raquettes · jour'),
      stat(c.snowFoyer, 'cm', 'Neige au foyer', c.sources?.snowFoyer),
      stat(c.snowRefuge, 'cm', 'Au refuge', c.sources?.snowRefuge),
    );
    $('[data-card-foot]', card).textContent = b?.current ? 'Bulletin du '+b.date.split('-').reverse().join('/') : detail || (c.season === 'closed' ? (c.message || 'Les informations seront publiées à l’ouverture.') : c.lastGroomedAt ? `Dernier damage : ${when(c.lastGroomedAt)}.` : c.updatedAt ? `Mis à jour ${when(c.updatedAt)}.` : 'Les informations seront publiées à l’ouverture.');
  }

  // page conditions
  const full = $('[data-conditions]');
  if (full) {
    $('[data-cond-stats]').replaceChildren(
      stat(c.snowFoyer, 'cm', 'Foyer · '+facts.baseAltitude.toLocaleString('fr-FR')+' m', c.sources?.snowFoyer),
      stat(c.snowRefuge, 'cm', 'Refuge · '+facts.hutAltitude.toLocaleString('fr-FR')+' m', c.sources?.snowRefuge),
      stat(c.airTemp, '°C', 'Température de l’air', c.sources?.airTemp),
      stat(c.snowTemp, '°C', 'Température de la neige'),
      stat(c.humidity, '%', 'Humidité de l’air', c.sources?.humidity),
    );
    $('[data-risk]').parentElement.hidden=false;
    $('[data-snow-states]').hidden=false;
    $('[data-estimate-note]')?.remove();
    if (b) {
      const stats = $('[data-cond-stats]');
      [...stats.children].forEach((el,i) => {
        if ([c.snowFoyer,c.snowRefuge,c.airTemp,c.snowTemp,c.humidity][i] == null) el.remove();
      });
      if (!b.current) {
        $('[data-risk]').parentElement.hidden = true;
        $('[data-snow-states]').hidden = true;
      }
    }
    if (Object.values(c.sources || {}).includes('meteo')) {
      const note = h('p', { 'data-estimate-note':true,class: 'legend', text: 'Les valeurs marquées « estimation météo » sont calculées automatiquement par un modèle météo (coordonnées du col) en attendant la mesure du dameur ; elles peuvent différer du terrain.' });
      $('[data-cond-stats]').after(note);
    }
    const risk = $('[data-risk]');
    if (risk) {
      risk.replaceChildren(
        h('span', { class: 'risk', role: 'img', 'aria-label': c.avalancheRisk ? `Niveau ${c.avalancheRisk} sur 5` : 'Non communiqué' }, ...[1, 2, 3, 4, 5].map((i) => h('i', { class: i <= (c.avalancheRisk || 0) ? 'on' : '' }))),
        h('span', { text: c.avalancheRisk ? ` Niveau ${c.avalancheRisk} / 5` : ' Non communiqué' }),
      );
    }
    const states = $('[data-snow-states]');
    if (states) states.replaceChildren(...(c.snowStates?.length ? c.snowStates.map((k) => h('span', { class: 'chip', text: snowStates[k] || k })) : [h('span', { class: 'muted', text: 'État de la neige non renseigné.' })]));
    $('[data-groomed]').textContent = c.lastGroomedAt ? `Dernier damage : ${when(c.lastGroomedAt)}` : 'Aucun damage enregistré pour le moment';
    $('[data-updated]').textContent = c.updatedAt ? `Informations mises à jour ${when(c.updatedAt)}.` : '';
    if (b) {
      $('[data-groomed]').textContent = b.damage || (b.current ? 'Bulletin du jour' : 'Vérifiez le bulletin officiel avant votre départ.');
      const reopened = trails.filter(t=>b.reopened?.includes(t.id) && t.status==='open');
      const change=b.current && b.changed ? 'Dernier changement détecté le '+dtReport(b.changed) : '';
      $('[data-updated]').replaceChildren(detail,...(change?[h('br'),change]:[]));
      if(reopened.length) $('[data-updated]').append(h('br'),'Réouverture signalée · '+reopened.map(t=>t.name).join(', '));
      if (b.current) $('[data-season]').textContent = 'Enneigement';

    }
    if (!b?.current) $('[data-season]').textContent = seasonLabel;
    $('[data-season-dot]').className = `dot ${tone}`;

  }

  // listes de pistes
  {
    const colour=t=>t.accessible?'open':t.status==='open'?'closed':t.status;
    const row = t => h('li', {class:'trail '+colour(t),'data-id':t.id,'data-report':t.status},
      h('span',{class:'trail__n',text:t.num}),
      h('span',{class:'trail__name'},t.name,
        t.kind==='ski'&&t.accessible&&t.groomedAt?h('span',{class:'trail__sub',text:'damée '+when(t.groomedAt)}):null,
        t.note?h('span',{class:'trail__sub',text:t.note}):null),
      (b&&full&&t.accessible)?null:h('span',{class:'badge '+colour(t),text:trailBadge(t)}));
    for (const [selector,list] of [['[data-trails-ski]',ski],['[data-trails-raq]',raq]]) {
      const root = $(selector);
      if (!root) continue;
      const visible = full && b ? list.filter(t => t.status === 'open') : list;
      if(!mounted||full)root.replaceChildren(...visible.map(row));
      else for(const t of visible){
        const li=$('[data-id="'+t.id+'"]',root);
        if(!li)continue;
        li.className='trail '+colour(t);
        li.dataset.report=t.status;
        const badge=$('.badge',li);
        badge.className='badge '+colour(t);
        badge.textContent=trailBadge(t);
      }
      if (full) {
        root.previousElementSibling.querySelector(".total")?.remove();
        if (b) root.previousElementSibling.textContent = list === ski ? 'Ski · bilan du jour' : 'Raquettes · bulletin du jour';
        root.previousElementSibling.append(h('span',{class:'total',text:String(visible.length)}));
        if (!visible.length) root.append(h('li',{class:'muted',text:'Aucune ouverture confirmée pour le moment.'}));
      }
    }
  }

  // Sur téléphone, les prix à la journée doivent précéder les abonnements.
  function dailyFirst(table) {
    if (table.id !== 'forfaits') return table;
    const rank = (i) => i === 0 ? 0 : table.columnIds[i] === 'day' ? 1 : table.columnIds[i] === 'week' ? 2 : 3;
    const order = table.columns.map((_,i)=>i).filter(i=>table.columnIds[i]!=='national').sort((a,b)=>rank(a)-rank(b));
    const reorder = values => order.map(i=>values[i]);
    return {...table, columns:reorder(table.columns), rows:table.rows.map(reorder)};
  }
  // tarifs
  $$('[data-tarifs]').forEach((root) => {
    const only = (root.dataset.tarifs || '').split(',').map((x) => x.trim()).filter(Boolean);
    const tables = tarifs.tables.filter((t) => !only.length || only.includes(t.id)).map(dailyFirst);
    if(!tables.length){root.replaceChildren(h('p',{text:'Tarifs indisponibles. Consultez le domaine.'}));return;}
    root.replaceChildren(...tables.map((t) => h('section', { class: 'table-block', id: t.id },
      h('h2', { text: t.id === 'forfaits' ? 'Forfaits de ski de fond' : t.title }),
      t.intro ? h('p', { class: 'intro', text: t.intro }) : null,
      h('div', { class: 'table-wrap', tabindex: '0', role: 'region', 'aria-label': t.title },
        h('table', { class: 'tarif' },
          h('thead', {}, h('tr', {}, ...t.columns.map((col, i) => h('th', { scope: 'col' }, col || h('span', { class: 'sr', text: 'Catégorie' }))))),
          h('tbody', {}, ...t.rows.map((r) => h('tr', {}, ...r.map((cell, i) => (i === 0 ? h('th', { scope: 'row', text: String(cell).replace(/^Alternatif/,'Ski classique (alternatif)'), style: 'font-weight:500' }) : h('td', { 'data-label': t.columns[i], text: cell && /^[\d,/ ]+$/.test(cell) ? `${cell} €` : cell || '—' }))))))),
      ),
      t.note ? h('p', { class: 'note', text: t.note }) : null)));
  });

  // événements
  const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const KIND = { sport: 'Sport', soiree: 'Soirée', stage: 'Stage', autre: 'Événement' };
  const longDate = (iso) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${iso}T12:00:00Z`));
  $$('[data-events]').forEach((root) => {
    const kind = root.dataset.kind;
    const limit = Number(root.dataset.limit || 0);
    let list = events.filter((e) => !kind || e.kind === kind);
    if (limit) list = list.slice(0, limit);
    if (!list.length) { root.replaceChildren(h('li', { class: 'muted', text: 'Aucun événement programmé pour le moment. Le programme sera publié ici.' })); return; }
    root.replaceChildren(...list.map((e) => {
      const [, mo, da] = e.date.split('-');
      const range = e.dateEnd ? `Du ${longDate(e.date)} au ${longDate(e.dateEnd)}` : longDate(e.date);
      const link = (e.kind==='soiree'?(document.body.classList.contains('page-soirees')?s.reservationUrl:'/soirees'):e.link) || (e.id==='e-glisse'?'https://www.destination-belledonne.com/offres/osez-le-nordique-au-barioz-crets-en-belledonne-fr-6940381/':null) || (e.kind === 'soiree' && !document.body.classList.contains('page-soirees') ? '/soirees' : null);
      return h('li', { class: `event event--${e.kind}` },
        h('div', { class: 'event__date' }, h('b', { text: String(Number(da)) }), h('span', { text: MONTHS[Number(mo) - 1] })),
        h('div', {}, h('h3', { text: e.title }),
          h('p', { text: [range.charAt(0).toUpperCase() + range.slice(1), e.subtitle,e.id==='e-glisse'&&e.date==='2027-01-24'?'9 h 30 – 16 h selon les conditions':e.kind==='soiree'?'Horaire à vérifier sur la réservation':/^e-bia/.test(e.id)?'Horaire à confirmer':null].filter(Boolean).join(' · ') }),
          e.description ? h('p', { text: e.description }) : null, e.price && e.kind!=='soiree' ? h('p', { text: `Tarif : ${e.price}` }) : null, link ? h('a',{href:link,rel:'noopener',text:link.startsWith('/')?'Détails et informations →':'Détails et informations ↗','aria-label':'Détails et informations '+e.title}) : h('a',{href:s.phone?'tel:'+s.phone.replace(/[^+0-9]/g,''):official,text:'Confirmer l’horaire auprès du foyer'})),
        h('span', { class: 'event__tag', text: KIND[e.kind] }));
    }));
  });

  document.dispatchEvent(new CustomEvent(mounted?'guide:refresh':'guide:ready',{detail:{tarifs,settings:s,trails,bulletin:b,staleAt}}));
  mounted=true;
}


showHoliday();
refresh().then(minute);

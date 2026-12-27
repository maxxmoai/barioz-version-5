// Génère dist/ à partir de src/ : assemble pages + partiels, gère les emplacements photo, sitemap, robots.
// Aucune dépendance : node build.mjs
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {seedTrails,seedTarifs,seedEvents} from './lib/seed.js';
import {defaults} from './lib/visitor.js';
import crypto from 'node:crypto';


const root = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(root, 'src');
const dist = path.join(root, 'dist');
const SITE = (process.env.SITE_URL || 'https://barioz-version-5.vercel.app').replace(/\/$/, '');

const read = (p) => fs.readFile(p, 'utf8');
const exists = async (p) => !!(await fs.stat(p).catch(() => null));

async function copyDir(from, to) {
  await fs.mkdir(to, { recursive: true });
  for (const e of await fs.readdir(from, { withFileTypes: true })) {
    const a = path.join(from, e.name);
    const b = path.join(to, e.name);
    if (e.isDirectory()) await copyDir(a, b);
    else await fs.copyFile(a, b);
  }
}

// ---- illustrations de remplacement (utilisées tant qu'aucune photo n'est fournie) ----
function scene(kind) {
  const trees = (y, n, s, off = 0) =>
    Array.from({ length: n }, (_, i) => {
      const x = off + (i * 480) / n + ((i * 37) % 23);
      const h = s + ((i * 11) % 9);
      return `<path d="M${x} ${y} l${h * 0.28} ${-h} l${h * 0.28} ${h}z" />`;
    }).join('');
  const extras = {
    moon: '<circle cx="360" cy="46" r="20" fill="var(--sky-hi)" opacity=".95"/><circle cx="368" cy="40" r="18" fill="var(--sky-lo)"/>',
    cabin: '<g fill="var(--ink-soft)"><rect x="150" y="150" width="70" height="38"/><path d="M142 152 l43 -34 43 34z"/></g><rect x="176" y="166" width="14" height="22" fill="var(--ember)"/>',
    tracks: '<g stroke="var(--snow-hi)" stroke-width="2" fill="none" opacity=".9"><path d="M-10 214 C120 170 230 214 490 150"/><path d="M-10 226 C120 182 230 226 490 162"/></g>',
    flag: '<g><path d="M300 190 V120" stroke="var(--ink-soft)" stroke-width="3"/><path d="M302 120 h38 l-10 12 10 12 h-38z" fill="var(--ember)"/></g>',
    none: '',
  };
  const map = { foyer: 'cabin', refuge: 'cabin', pistes: 'tracks', soirees: 'moon', evenements: 'flag', scolaires: 'flag', association: 'cabin', acces: 'tracks', hero: 'none' };
  return `<svg class="scene" viewBox="0 0 480 240" preserveAspectRatio="xMidYMid slice" role="img" aria-hidden="true" focusable="false">
<defs><linearGradient id="sky-${kind}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--sky-hi)"/><stop offset="1" stop-color="var(--sky-lo)"/></linearGradient></defs>
<rect width="480" height="240" fill="url(#sky-${kind})"/>
${kind === 'soirees' ? '<g fill="var(--snow-hi)" opacity=".85"><circle cx="40" cy="30" r="1.6"/><circle cx="110" cy="60" r="1.2"/><circle cx="230" cy="24" r="1.5"/><circle cx="300" cy="70" r="1.1"/><circle cx="430" cy="90" r="1.4"/></g>' : ''}
<path d="M0 150 L70 96 L120 128 L190 62 L250 118 L310 80 L390 140 L440 104 L480 128 V240 H0z" fill="var(--ridge-far)"/>
<path d="M0 178 L60 140 L130 168 L210 112 L290 160 L360 128 L430 164 L480 146 V240 H0z" fill="var(--ridge-mid)"/>
<g fill="var(--forest)">${trees(196, 22, 30)}</g>
<path d="M0 206 C90 188 170 214 260 198 C350 182 420 206 480 192 V240 H0z" fill="var(--snow-hi)"/>
<g fill="var(--forest)" opacity=".9">${trees(232, 16, 22, 6)}</g>
${extras[map[kind] || 'none']}
</svg>`;
}

// Cadrage de chaque photo (classes .fp-* dans site.css : aucun style en ligne, CSP stricte)
const FOCUS_WORDS = { top: 'fp-top', mid: 'fp-mid', low: 'fp-low' };
const SIZES = { hero: '100vw', pistes: '(min-width: 760px) 58vw, 100vw', foyer: '(min-width: 760px) 42vw, 100vw', refuge: '(min-width: 760px) 42vw, 100vw', soirees: '(min-width: 760px) 58vw, 100vw', association: '100vw' };

function jpegSize(buf) {
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const m = buf[i + 1];
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return null;
}
async function webpSet(name) {
  const dir = path.join(src, 'assets/img/photos');
  const out = [];
  for (const f of await fs.readdir(dir)) {
    const m = f.match(new RegExp(`^${name}-(\\d+)\\.webp$`));
    if (m) out.push([Number(m[1]), f]);
  }
  return out.sort((x, y) => x[0] - y[0]).map(([w, f]) => `/assets/img/photos/${f} ${w}w`).join(', ');
}

async function media(name, spec = '') {
  const [alt = '', focus = '', mode = ''] = spec.split('|');
  for (const ext of ['jpg', 'jpeg', 'webp', 'png', 'avif']) {
    const f = path.join(src, 'assets/img/photos', `${name}.${ext}`);
    if (await exists(f)) {
      const eager = !alt && mode !== 'decor' ? 'fetchpriority="high"' : 'loading="lazy"';
      const cls = `photo ${FOCUS_WORDS[focus] || `fp-${name}`}`;
      const dim = ext.startsWith('jp') ? jpegSize(await fs.readFile(f)) : null;
      const wh = dim ? ` width="${dim.w}" height="${dim.h}"` : '';
      const set = ext.startsWith('jp') ? await webpSet(name) : '';
      const img = `<img class="${cls}" src="/assets/img/photos/${name}.${ext}" alt="${alt}"${wh} ${eager} decoding="async">`;
      return set ? `<picture><source type="image/webp" srcset="${set}" sizes="${SIZES[name] || '100vw'}">${img}</picture>` : img;
    }
  }
  return scene(name);
}

async function optimg(name, alt = '') {
  for (const ext of ['jpg', 'jpeg', 'webp', 'png', 'avif']) {
    const f = path.join(src, 'assets/img/photos', `${name}.${ext}`);
    if (await exists(f)) {
      const set = ext.startsWith('jp') ? await webpSet(name) : '';
      const img = `<img class="plan-img" src="/assets/img/photos/${name}.${ext}" alt="${alt}" loading="lazy" decoding="async">`;
      return set ? `<picture><source type="image/webp" srcset="${set}" sizes="(min-width: 860px) 560px, 100vw">${img}</picture>` : img;
    }
  }
  return '';
}

const pages = [];
function jsonLd(meta) {
  if (meta.noindex || meta.path !== '/') return '';
  const data = {
    '@context':'https://schema.org', '@type':'WebSite', name:'Le Barioz',
    url:SITE, inLanguage:'fr-FR', description:meta.desc
  };
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}
let VER = 'dev';
const withVersions = (html) => html.replace(/(href|src)="(\/assets\/(?:css|js)\/[\w.-]+)"/g, (_, a, u) => `${a}="${u}?v=${VER}"`);

// Repères permanents lisibles même si le bulletin ou le JavaScript sont indisponibles.
function staticGuide(html){
  return html.replace(/(<ul class="trail-list" data-trails-(ski|raq)>)(<\/ul>)/g,(_,start,kind,end)=>{
    const rows=seedTrails().filter(t=>(t.kind==='ski')===(kind==='ski')).map(t=>{
      const from=defaults[t.id+'_start'];
      return '<li>'+t.name+' · '+String(defaults[t.id+'_km']).replace('.',',')+' km · '+from+(from==='Refuge'?' (montée à ajouter)':'')+'</li>';
    });
    return start+rows.join('')+end;
  });
}
function englishGuide(out){
  const words={
    'Aller au contenu':'Skip to content','Accueil':'Home','Navigation principale':'Main navigation',
    'Bulletin neige':'Snow report (FR)','Plan des pistes':'Trail map (FR)','Tarifs &amp; location':'Prices (FR)',
    '>Refuge<':'>Hut (FR)<','>Accès<':'>Directions (FR)<','Découvrir':'Explore','Agenda':'Events (FR)',
    'Soirées au refuge':'Concerts (FR)','Sorties scolaires':'Schools (FR)','L’association':'About (FR)',
    'Contact du foyer':'Check contact','Actions rapides':'Quick actions','>Bulletin<':'>Snow (FR)<',
    'Bulletin →':'Report (FR) →','Vérifiez les conditions du jour':'Check today’s conditions',
    'Guide indépendant':'Independent guide','Source officielle':'Official report (FR)','Signaler une erreur':'Report an error',
    'Réessayer':'Retry','Voir le bulletin officiel':'Official report (FR)',
    'Le bulletin en direct nécessite JavaScript. Le 1er janvier 2027, foyer et refuge fermés et pistes de ski non sécurisées.':'Live conditions require JavaScript. On 1 January 2027 the centre and hut are closed and ski trails are not secured.'
  };
  const [before,rest]=out.replace('lang="fr"','lang="en"').replace('fr_FR','en_GB').split('<footer ');
  const [footer,dock]=rest.split('</footer>');
  const translate=s=>Object.entries(words).reduce((a,[k,v])=>a.replaceAll(k,v),s);
  return translate(before)+'<footer lang="fr" '+footer+'</footer>'+translate(dock);
}

async function build() {
  {
    const h = crypto.createHash('sha1');
    h.update(await read(fileURLToPath(import.meta.url)));
    for(const dir of ['pages','partials']){
      for(const file of (await fs.readdir(path.join(src,dir))).sort())h.update(await read(path.join(src,dir,file)));
    }
    for (const f of ['../lib/seed.js','../lib/visitor.js','assets/js/access.js','assets/js/prices.js','assets/js/guide.js', 'assets/css/site.css', 'assets/css/admin.css', 'assets/js/site.js', 'assets/js/admin.js', 'sw.js']) h.update(await read(path.join(src, f)).catch(() => ''));
    VER = h.digest('hex').slice(0, 8);
  }
  await fs.rm(dist, { recursive: true, force: true });
  await fs.mkdir(dist, { recursive: true });
  await copyDir(path.join(src, 'assets'), path.join(dist, 'assets'));
  for(const name of ['guide','site','admin']){
    const file=path.join(dist,'assets/js',name+'.js');
    await fs.writeFile(file,(await read(file)).replace(/(\.\/(?:access|prices)\.js)'/g,"$1?v="+VER+"'"));
  }
  const partials = {};
  for (const f of await fs.readdir(path.join(src, 'partials'))) {
    partials[f.replace('.html', '')] = await read(path.join(src, 'partials', f));
  }

  for (const f of (await fs.readdir(path.join(src, 'pages'))).filter((x) => x.endsWith('.html'))) {
    let html = await read(path.join(src, 'pages', f));
    const m = html.match(/^<!--meta:(.*?)-->\s*/s);
    if (!m) throw new Error(`${f} : bloc <!--meta:{...}--> manquant`);
    const meta = JSON.parse(m[1]);
    html = html.slice(m[0].length);

    const page = partials.layout
      .replaceAll('{{head-title}}', meta.path === '/' ? meta.title : `${meta.title} · Espace Nordique du Barioz`)
      .replaceAll('{{desc}}', meta.desc)
      .replaceAll('{{site}}', SITE)
      .replaceAll('{{canonical}}', `${SITE}${meta.path === '/' ? '' : meta.path}`)
      .replace('{{robots}}', meta.noindex ? 'noindex, nofollow' : 'index, follow')
      .replace('{{header}}', meta.bare ? '' : partials.header)
      .replace('{{footer}}', meta.bare ? '' : partials.footer)
      .replace('{{body-class}}', meta.bodyClass || 'page-' + meta.nav+' loading-data')
      .replace('{{jsonld}}', jsonLd(meta))
      .replace('{{content}}', html)
      .replace('href="/conditions#webcam"', meta.path === '/' || meta.path === '/conditions' ? 'href="#webcam"' : 'href="/conditions#webcam"')
      .replace('{{guide}}', meta.bare ? '' : '<script type="module" src="/assets/js/guide.js"></script>')
      .replace('{{scripts}}', meta.scripts || '<script type="module" src="/assets/js/site.js"></script>');

    let out = withVersions(page).replace(new RegExp(`data-nav="${meta.nav}"`, 'g'), `data-nav="${meta.nav}" aria-current="page"`);
    if(meta.nav==='en')out=englishGuide(out);
    if(meta.nav==='pistes')out=staticGuide(out);
    if(['foyer','refuge','soirees','evenements'].includes(meta.nav)){
      // Le catalogue de référence est daté et distinct de la grille modifiable.
      const key=meta.nav;
      const isAgenda=['soirees','evenements'].includes(key);
      const tables=seedTarifs().tables.filter(t=>key==='foyer'?['forfaits','raquettes','location'].includes(t.id):t.id===key);
      const content=isAgenda?'<ul>'+seedEvents().filter(e=>e.published&&(key!=='soirees'||e.kind==='soiree')).sort((a,b)=>a.date.localeCompare(b.date))
        .map(e=>'<li>'+e.date.split('-').reverse().join('/')+' · '+e.title+'</li>').join('')+'</ul>':
        tables.map(table=>{
          const columns=table.columns.map((_,i)=>i).filter(i=>table.id!=='forfaits'||i!==1);
          return '<h3>'+table.title+'</h3><div class="table-wrap"><table class="tarif">'+[table.columns,...table.rows]
            .map((r,n)=>'<tr>'+columns.map(i=>n&&i?'<td>'+ (r[i]?r[i]+' €':'—')+'</td>':'<th>'+r[i]+'</th>').join('')+'</tr>').join('')+'</table></div><p>'+table.note+'</p>';
        }).join('');
      out=out.replace('</main>','<noscript><section class="wrap"><h2>Référence du 27 décembre 2026</h2><p>Archive indicative. Vérifiez les dates et les prix auprès du domaine avant votre visite.</p>'+content+'</section></noscript></main>');
    }
    const tokens = [...out.matchAll(/\{\{media:([\w-]+)(?:\|([^}]*))?\}\}/g)];
    for (const t of tokens) out = out.replace(t[0], await media(t[1], t[2] || ''));
    for (const t of [...out.matchAll(/\{\{optimg:([\w-]+)(?:\|([^}]*))?\}\}/g)]) out = out.replace(t[0], await optimg(t[1], t[2] || ''));

    const target = meta.path === '/' ? path.join(dist, 'index.html') : path.join(dist, meta.path.slice(1), 'index.html');
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, out);
    if (!meta.noindex) pages.push(meta.path);
  }

  const notFound = partials.layout
    .replaceAll('{{head-title}}', 'Page introuvable · Espace Nordique du Barioz')
    .replaceAll('{{desc}}', 'Page introuvable')
    .replaceAll('{{site}}', SITE)
    .replaceAll('{{canonical}}', SITE)
    .replace('{{guide}}', '').replace('{{robots}}', 'noindex')
    .replace('{{header}}', partials.header)
    .replace('{{footer}}', partials.footer)
    .replace('{{body-class}}', '')
    .replace('{{scripts}}', '<script type="module" src="/assets/js/site.js"></script>')
    .replace('{{jsonld}}', '')
    .replace('{{content}}', '<main id="main" class="wrap section"><h1>Page introuvable</h1><p>Cette page n’existe pas ou a été déplacée.</p><p><a class="btn" href="/">Retour à l’accueil</a></p></main>');
  await fs.writeFile(path.join(dist, '404.html'), withVersions(notFound));

  await fs.writeFile(path.join(dist, 'sw.js'), (await read(path.join(src, 'sw.js'))).replaceAll('__V__', VER).replace('__PAGES__',JSON.stringify(pages)));
  await fs.writeFile(path.join(dist, 'manifest.webmanifest'), JSON.stringify({
    name: 'Le Barioz', short_name: 'Barioz', lang: 'fr', start_url: '/', scope: '/', display: 'standalone',
    background_color: '#0a2141', theme_color: '#0a2141',
    icons: [
      { src: '/assets/img/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/assets/img/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/assets/img/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }));
  const urls = pages.sort().map((p) => `<url><loc>${SITE}${p === '/' ? '' : p}</loc></url>`).join('');
  await fs.writeFile(path.join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`);
  await fs.writeFile(path.join(dist, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
  console.log(`build OK : ${pages.length} pages -> dist/`);
}

await build();

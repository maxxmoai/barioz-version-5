// Exerce la chaîne complète du guide indépendant avec deux sources HTML locales.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {createServer} from '../server.mjs';
import {seedTrails} from '../lib/seed.js';
import {set} from '../lib/store.js';
import {source} from '../lib/bulletin.js';
import {parisDay} from '../src/assets/js/access.js';
for(const k of ['UPSTASH_REDIS_REST_URL','KV_REST_API_URL','VERCEL','BARIOZ_MODE'])delete process.env[k];
process.env.DATA_FILE=join(mkdtempSync(join(tmpdir(),'barioz-public-')),'db.json');
const RealDate=Date,baseTime=RealDate.now();
let start=RealDate.parse('2026-12-27T11:00:00+01:00');
globalThis.Date=class extends RealDate{
  constructor(...a){super(...(a.length?a:[start+RealDate.now()-baseTime]))}
  static now(){return start+RealDate.now()-baseTime}
};
const row=(...values)=>'<tr>'+values.map(v=>'<td>'+v+'</td>').join('')+'</tr>';
const rows=kind=>seedTrails().filter(t=>t.kind===kind).map(t=>{
  const label=t.num+' '+t.name;
  const open=['s1','s6','s8','s12','s13','r1','r2','r3','r5'].includes(t.id);
  return kind==='ski'?row(label,open?'x':'',open?'':'x'):row(label,open?'ouvert':'fermé');
}).join('');
let invalid=false;
global.fetch=async url=>{
  if(url===source){
    const date=new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Paris'}).format(Date.now());
    return new Response(invalid?'<p>Erreur HTML</p>':'<p>'+date+'</p><p>Dernier damage : ce matin</p><p>ATTENTION Faible enneigement sur le bas du domaine. '+('Note de terrain. '.repeat(8))+'</p><table>'+
      row('PISTES DE SKI','ouvert','fermé')+rows('ski')+row('ITINERAIRES RAQUETTE','état des itinéraires')+rows('raquette')+'</table>');
  }
  assert.equal(url,'https://espacenordiquedubarioz.fr/');
  return new Response('<p>tél provisoire en attendant le rétablissement : </p><p>04 76 08 75 00</p>');
};
const server=createServer();
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
const errors=[];
const context=await browser.newContext({hasTouch:true,viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
let status=200,delay=0;
await context.route('**/*',async r=>{
  const url=r.request().url();
  if(!url.startsWith(base))return r.abort();
  if(url.endsWith('/api/public')){
    if(delay)await new Promise(res=>setTimeout(res,delay));
    if(status!==200)return r.fulfill({status,body:'indisponible'});
  }
  return r.continue();
});
const page=await context.newPage();
page.on('pageerror',e=>errors.push(e.message));
page.setDefaultTimeout(5000);
const go=async path=>{
  await page.goto(base+path);
  await page.waitForFunction(()=>!document.body.classList.contains('loading-data'));
};
const count=()=>page.locator('.trail:visible').count();
const btn=value=>'[data-trail-filter] button[value="'+value+'"]';
try{
  assert.equal(readFileSync('dist/sitemap.xml','utf8').match(/<loc>/g).length,11);
  for(const name of ['','conditions/','foyer/','pistes/','en/']){
    const raw=readFileSync('dist/'+name+'index.html','utf8');
    assert.doesNotMatch(raw,/tel:|04 76 71 06 47|les7laux.com\/fr\/cart/);
  }
  await go('/pistes');
  assert.match(await page.getAttribute('.nav__phone','href'),/0476087500/);
  await page.click(btn('ski'));await page.click(btn('open'));
  assert.equal(await count(),5);
  await page.reload();await page.waitForSelector(btn('open'));
  assert.equal(await count(),5);
  await page.click(btn('all'));await page.click(btn('open'));await page.click(btn('ski'));
  assert.equal(await count(),5);
  await page.goBack();assert.equal(await count(),9);
  await go('/pistes?sport=4&level=1&start=1&state=1#parcours');
  assert.equal(await count(),0);
  assert.match(await page.innerText('[data-trail-filter]'),/Aucune verte/);
  for(const [x,y] of [[.5,.5],[.25,.25],[.25,.75],[.75,.25],[.75,.75]]){
    await page.locator('.plan__zoom').tap();
    if(x===.75||x===.25)await page.locator('.zoom-controls button').last().click();
    if(y===.75)await page.locator('.zoom-controls button').last().click();
    const box=await page.locator('dialog .lightbox__x').boundingBox();
    await page.touchscreen.tap(box.x+x*box.width,box.y+y*box.height);
    await page.waitForSelector('dialog',{state:'detached'});
    assert.ok(await page.locator('.plan__zoom').evaluate(el=>document.activeElement===el));
  }
  await page.click('.plan__zoom');await page.keyboard.press('Escape');
  await page.waitForSelector('dialog',{state:'detached'});
  console.log('Bulletin public, filtres dans les deux sens, départ, zoom tactile et clavier OK');
  for(const [width,height] of [[320,700],[390,700],[320,350]]){
    await page.setViewportSize({width,height});
    await go('/');
    assert.match(await page.innerText('[data-message]'),/Faible enneigement.*Lire la note/s);
    await go('/foyer#budget');
    await page.selectOption('#quantity','2');
    await page.click('.estimate > button');
    await page.selectOption('#profile2','junior');
    assert.match(await page.innerText('#budget output'),/60,10.*Hors support/s);
    await page.click('.estimate > button');
    await page.focus('#activity');
    for(const key of [...Array(18).fill('Tab'),...Array(18).fill('Shift+Tab')]){
      await page.keyboard.press(key);
      const hidden=await page.evaluate(()=>{
        const el=document.activeElement;
        if(!el.closest('#budget'))return '';
        const r=el.getBoundingClientRect();
        const top=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
        return (el===top||el.contains(top))?'':el.id||el.tagName;
      });
      assert.equal(hidden,'','Champ recouvert à '+width+' px · '+hidden);
    }
    await page.evaluate(()=>{
      const k='bz:public:v4',copy=JSON.parse(localStorage.getItem(k));
      copy.at-=3*86400000;
      localStorage.setItem(k,JSON.stringify(copy));
    });
    status=503;
    await go('/foyer');
    assert.ok(await page.locator('[data-price-age]').isVisible());
    assert.equal(await page.locator('[href^="tel:"]').count(),0);
    await page.selectOption('#quantity','3');
    status=200;await page.click('[data-retry]');
    await page.waitForSelector('[data-warning]',{state:'hidden'});
    assert.equal(await page.inputValue('#quantity'),'3');
  }
  console.log('Alerte longue, trois groupes, navigation clavier et récupération après 503 OK');
  delay=2500;
  await page.goto(base+'/foyer');
  await page.waitForSelector('#activity');
  assert.equal(await page.locator('[href^="tel:"]').count(),0);
  await page.selectOption('#quantity','2');
  await page.waitForSelector('.nav__phone[href^="tel:"]',{state:'attached'});
  assert.equal(await page.inputValue('#quantity'),'2');
  console.log('Tarifs utilisables pendant la lecture lente du bulletin');
  delay=0;
  await go('/acces');
  for(const city of ['Grenoble','Theys','']){
    await page.selectOption('#origin',city);
    const u=new URL(await page.getAttribute('[data-directions]','href'));
    assert.equal(u.searchParams.get('origin'),city?city+', France':null);
    assert.equal(u.searchParams.get('destination'),'45.3251063,6.0474712');
    const gps=await page.locator('[data-directions]').boundingBox();
    const map=await page.locator('.region').boundingBox();
    assert.ok(gps.y<map.y);
  }
  start=RealDate.parse('2026-12-27T16:59:58+01:00')-RealDate.now()+baseTime;
  await go('/pistes');
  await page.waitForFunction(()=>!document.querySelector('[data-trails-ski] .open'));
  assert.equal(await page.locator('[data-trails-raq] .badge.open').count(),4);
  start=RealDate.parse('2027-01-01T10:00:00+01:00');
  await go('/en');
  assert.match(await page.innerText('[data-en-status]'),/closed/);
  assert.match(await page.innerText('[data-holiday]'),/1 January 2027/);
  assert.match(await page.innerText('[data-message]'),/Low snow cover/);
  await go('/foyer');
  assert.match(await page.locator('.page-head [data-bind=hours]').innerText(),/Fermé/);
  await go('/pistes');
  assert.equal(await page.locator('[data-trails-ski] .badge.open').count(),0);
  start=RealDate.parse('2027-01-30T10:00:00+01:00');
  await go('/soirees');
  assert.equal(await page.locator('.event').count(),5);
  assert.equal(await page.locator('script[type="application/ld+json"]').count(),0);
  invalid=true;await set('bulletin:v2',{slot:-1});
  await go('/conditions');
  assert.equal(await page.locator('.trail.open').count(),0);
  assert.ok(await page.locator('[data-warning]').isVisible());
  invalid=false;await set('bulletin:v2',{slot:-1});
  console.log('GPS, changement à 17 h, exception bilingue, lendemain de concert et HTML invalide OK');
  start=RealDate.parse('2026-12-27T11:00:00+01:00');
  delay=360;
  await page.addInitScript(()=>{
    window.shifts=0;
    new PerformanceObserver(batch=>{for(const entry of batch.getEntries())if(!entry.hadRecentInput)window.shifts+=entry.value}).observe({type:'layout-shift',buffered:true});
  });
  const urls=['/','/en','/pistes','/conditions','/foyer','/acces','/refuge','/evenements','/soirees','/scolaires','/association'];
  for(const width of [320,390,1280]){
    const scores=[];
    await page.setViewportSize({width,height:830});
    for(const url of urls){
      await go(url);
      await page.waitForTimeout(100);
      assert.equal(await page.locator('.guide-info,.guide-byline,header a[href="/guide"]').count(),0);
      assert.equal(await page.locator('footer details a[href="/guide"]').count(),1);
      assert.equal(await page.locator('main [data-holiday]').count(),1);
      if(url==='/'){
        const heights=await page.evaluate(()=>[document.querySelector('header').getBoundingClientRect().bottom,document.querySelector('.panorama').getBoundingClientRect().top]);
        assert.ok(Math.abs(heights[0]-heights[1])<1,'La photo commence juste sous le menu');
      }
      if(process.env.SHOTS&&width===320&&['/','/conditions','/foyer','/acces','/en'].includes(url))await page.screenshot({path:join(process.env.SHOTS,'public-'+(url.slice(1)||'home')+'.png')});
      scores.push([url,await page.evaluate(()=>window.shifts.toFixed(3))]);
      await page.evaluate(readFileSync('node_modules/axe-core/axe.min.js','utf8'));
      const findings=await page.evaluate(async()=>(await window.axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','best-practice']})).violations.map(v=>v.id));
      assert.deepEqual(findings,[],url+' '+width+' · axe '+findings.join(', '));
      for(const colorScheme of ['light','dark']){
        await page.emulateMedia({colorScheme});
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),url+' '+width+' '+colorScheme);
      }
    }
    console.log('Décalage cumulé en laboratoire',width,JSON.stringify(scores));
  }
  assert.deepEqual(errors,[]);
  console.log('axe · 11 pages × 3 formats sans anomalie détectée');
  const offline=await browser.newContext({viewport:{width:390,height:844}});
  const tab=await offline.newPage();
  await offline.route(/^https:/,r=>r.abort());
  await tab.goto(base+'/');
  await tab.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
  await tab.waitForSelector('[data-card-grid] .stat');
  await offline.setOffline(true);
  for(const [url,selector] of [['/pistes?sport=4#parcours','.page-pistes'],['/refuge','.page-refuge'],['/foyer?route=s1#budget','.page-foyer']]){
    await tab.goto(base+url);
    await tab.waitForSelector(selector,{timeout:5000});
    await tab.waitForSelector('[data-warning]:visible',{timeout:5000});
    assert.equal(await tab.locator('.badge.open').count(),0);
  }
  console.log('Service worker · destinations conservées sans réseau et aucun faux feu vert');
}finally{
  await browser.close();server.close();
}

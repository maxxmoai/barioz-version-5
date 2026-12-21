import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { seedTrails } from '../lib/seed.js';
import { extract, project, bulletin } from '../lib/bulletin.js';
import { get, set } from '../lib/store.js';

process.env.DATA_FILE = join(mkdtempSync(join(tmpdir(),'bulletin-')), 'db.json');
for (const name of ['UPSTASH_REDIS_REST_URL','KV_REST_API_URL','VERCEL']) delete process.env[name];
const row = (...cells) => '<tr>'+cells.map(c=>'<td>'+c+'</td>').join('')+'</tr>';
const rows = kind => seedTrails().filter(t=>t.kind===kind).map(t=>{
  const name=t.num+' '+t.name.replace('œ','oe');
  return kind==='ski' ? row(name,t.num<=2?'X':'',t.num===2?'x':'') : row(name,t.num===3?'OUVERT':'');
}).join('');
const html = '<p>Lundi 21 décembre 2026</p><table>'+row('Hauteur de neige au foyer','0')+
  row('ITINERAIRES RAQUETTE','état des itinéraires')+rows('raquette')+
  row('PISTES DE SKI','ouvert','fermé')+rows('ski')+'</table>';
const report=extract(html);
assert.deepEqual(report.open,['s1','r3']);
assert.equal(report.values.snowFoyer,0);
assert.equal(report.values.snowRefuge,null);
assert.throws(()=>extract(html.replace('ouvert','fermé')));
assert.throws(()=>extract(html.replace('Le Plateau','Autre')));
assert.throws(()=>extract(html.replace('décembre','inconnu')));
const checked=Date.parse('2026-12-21T22:59Z');
const count = result => result.trails.filter(t=>t.status==='open').length;
assert.equal(count(project({report,checked},checked)),2);
assert.equal(count(project({report,checked},checked+60000)),0);
assert.equal(count(project({report,checked,error:true},checked)),0);
const today = new Date().toLocaleDateString('fr-FR',{timeZone:'Europe/Paris',day:'numeric',month:'long',year:'numeric'});
let calls=0;
global.fetch=async()=>{calls++;return new Response(html.replace('21 décembre 2026',today))};
await set('trails',[{id:'internal'}]);
await Promise.all([bulletin(),bulletin()]);
assert.equal(count(await bulletin()),2);
assert.equal(calls,1);
assert.deepEqual(await get('trails'),[{id:'internal'}]);
await set('bulletin:v1',{slot:-1,report});
global.fetch=async()=>new Response('',{status:503});
assert.equal((await bulletin()).bulletin.error,true);
assert.equal(count(await bulletin()),0);
console.log('Bulletin OK · import, erreurs, minuit à Paris, cache et séparation équipe');

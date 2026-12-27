import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {access,noticeFor,outsideSkiHours,parisDay,trailBadge} from '../src/assets/js/access.js';
import {cents} from '../src/assets/js/prices.js';
import {defaults} from '../lib/visitor.js';
import {diagnose} from '../lib/monitor.js';
import {seedDemoUsers,handle} from '../lib/api.js';
import {get} from '../lib/store.js';

const day='2026-12-27', now=Date.parse(day+'T11:00:00+01:00');
const facts={...defaults,opening:'09:00',closing:'17:00'};
const b={checked:now,lastSuccess:now,current:true,date:day};
const data={settings:{facts},conditions:{season:'open'},trails:['ski','raquette'].map(kind=>({kind,status:'open',confirmedDay:day}))};
const at=(time,date=day)=>Date.parse(date+'T'+time+':00+01:00');
for(const mode of ['official','team']){
  for(const time of ['08:59','09:00','16:59','17:00','17:01']){
    const t=at(time);
    const d=mode==='team'?data:{...data,bulletin:{...b,checked:t}};
    const state=access(d,t);
    assert.equal(state.trails[0].accessible,time>='09:00'&&time<'17:00');
    assert.equal(state.trails[1].accessible,true);
    if(time==='17:00')assert.match(trailBadge(state.trails[0]),/fermé/);
    assert.ok(!access(d,t,true).trails.some(r=>r.accessible));
    assert.ok(!access(d,at('00:01','2026-12-28')).trails.some(r=>r.accessible));
  }
}
assert.ok(noticeFor('2026-12-31'));
assert.ok(!noticeFor('2027-01-02'));
assert.ok(outsideSkiHours('2027-01-01','10:00',60,facts));
assert.ok(outsideSkiHours(day,'15:30',61,{...facts,closing:'16:30'}));
assert.ok(!outsideSkiHours(day,'15:30',60,{...facts,closing:'16:30'}));
assert.equal(diagnose(b,now,now).collection,'current');
assert.equal(diagnose({...b,date:'2026-12-26'},now,now).collection,'waiting-today');
assert.equal(diagnose({...b,error:true},now,now).collection,'source-error');
assert.equal(diagnose(b,now-7200000,now).scheduler,'missing');
assert.equal(diagnose(b,now,now).alert,false);
assert.equal(parisDay(at('00:01')),day);
for(const k of ['UPSTASH_REDIS_REST_URL','KV_REST_API_URL','VERCEL','NODE_ENV'])delete process.env[k];
process.env.WEATHER_DISABLED='1';process.env.BARIOZ_MODE='team';
process.env.DATA_FILE=join(mkdtempSync(join(tmpdir(),'barioz-release-')),'db.json');
const req=(method,path,body,cookie='')=>handle({method,path:'/api'+path,body,ip:'local',headers:{'content-type':'application/json',cookie}});
await seedDemoUsers();
const login=async who=>(await req('POST','/login',{email:who+'@barioz.local',password:'barioz-demo-2026'})).headers['Set-Cookie'].split(';')[0];
const admin=await login('admin'),view=await login('visiteur');
const prices=(await req('GET','/public')).json.tarifs;
const table=prices.tables.find(t=>t.id==='forfaits');
table.rows[1][0]='Accès adulte';
table.columns[6]='Billet journalier';
assert.equal((await req('PUT','/tarifs',prices,admin)).status,200);
const saved=(await req('GET','/public')).json.tarifs;
for(const [row,expected] of Object.entries({adult:950,junior:600,reduced:650,senior:300}))
  assert.equal(cents(saved.tables,'forfaits',row,'day'),expected);
for(const type of ['classic-low','classic','skating-low','skating','walk'])
  for(const duration of ['half','day'])assert.ok(cents(saved.tables,'location',type,duration)>0);
assert.equal(cents(saved.tables,'location','absent','day'),null);
assert.equal((await req('PUT','/tarifs',prices,admin)).status,409);
const dup=saved.tables.find(t=>t.id==='forfaits');
dup.rows[0][0]=dup.rows[1][0];
assert.equal((await req('PUT','/tarifs',saved,admin)).status,400);
assert.deepEqual((await req('GET','/audit',null,view)).json,[]);
assert.deepEqual((await req('GET','/tokens',null,view)).json.tokens,[]);
assert.ok(!JSON.stringify((await req('GET','/users',null,view)).json).includes('Admin démo'));
const me=async cookie=>(await req('GET','/me',null,cookie)).json.user;
const a=await login('foyer'),other=await login('foyer'),id=(await me(a)).id;
await req('POST','/logout',{},a);
assert.equal(await me(a),null);
assert.ok(await me(other));
assert.equal((await req('PUT','/users/'+id,{revokeSessions:true},admin)).status,200);
assert.equal(await me(other),null);
const third=await login('foyer');
await req('PUT','/users/'+id,{role:'coach'},admin);
assert.equal(await me(third),null);
const patch=(id,note)=>req('PATCH','/trails/'+id,{note,revision:0},admin);
assert.deepEqual((await Promise.all([patch('s1','a'),patch('s2','b')])).map(r=>r.status),[200,200]);
assert.equal((await patch('s1','c')).status,409);
assert.deepEqual((await get('trails')).slice(0,2).map(t=>t.note),['a','b']);
console.log('Horaires, changements de jour, diagnostic, tarifs, démonstration, révocation et conflits OK');

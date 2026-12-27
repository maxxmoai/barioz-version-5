// Redis éphémère, sans TCP. L’adaptateur REST de test relaie les commandes à redis-cli.
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
import * as db from '../lib/store.js';
import {handle,seedDemoUsers} from '../lib/api.js';

const dir=await mkdtemp(join(tmpdir(),'barioz-redis-')),sock=join(dir,'redis.sock');
for(const k of ['UPSTASH_REDIS_REST_URL','KV_REST_API_URL','VERCEL','NODE_ENV'])delete process.env[k];
process.env.WEATHER_DISABLED='1';
process.env.BARIOZ_MODE='team';
process.env.DATA_FILE=join(dir,'fixture.json');
await seedDemoUsers();
const users=await db.get('users');
const server=spawn('redis-server',['--dir',dir,'--save','','--port','0','--unixsocket',sock,'--unixsocketperm','700']);
const run=async(...cmd)=>JSON.parse((await promisify(execFile)('redis-cli',['--json','-s',sock,...cmd.map(String)])).stdout);
let commands=0;
try{
  for(let i=0;i<80;i++){
    try{if(await run('PING')==='PONG')break}catch{}
    await delay(50);
  }
  process.env.KV_REST_API_URL='http://test.invalid';
  process.env.KV_REST_API_TOKEN='fiction';
  global.fetch=async (url,options)=>{
    assert.equal(url,'http://test.invalid');
    commands++;
    const result=await run(...JSON.parse(options.body));
    return Response.json({result});
  };
  await db.set('users',users);
  const req=(method,path,body,cookie='')=>handle({method,path:'/api'+path,body,ip:'local',headers:{'content-type':'application/json',cookie}});
  const auth=await req('POST','/login',{email:'admin@barioz.local',password:'barioz-demo-2026'});
  assert.equal(auth.status,200);
  const cookie=auth.headers['Set-Cookie'].split(';')[0];
  const edit=(id,note,revision)=>req('PATCH','/trails/'+id,{note,revision},cookie);
  await req('GET','/public');
  for(let i=0;i<5;i++){
    const responses=await Promise.all(['s1','s2'].map(id=>edit(id,'note '+i,i)));
    assert.deepEqual(responses.map(r=>r.status),[200,200]);
    assert.deepEqual((await db.get('trails')).slice(0,2).map(t=>t.note),['note '+i,'note '+i]);
  }
  assert.equal((await db.get('audit')).length,10);
  const pair=await Promise.all([edit('s1','a',5),edit('s1','b',5)]);
  assert.deepEqual(pair.map(r=>r.status).sort(),[200,409]);
  assert.equal((await db.get('audit')).length,11);
  const copy={};
  for(const key of ['settings','tarifs','events','conditions','trails'])copy[key]=await db.get(key);
  await writeFile(join(dir,'copy.json'),JSON.stringify(copy),{mode:0o600});
  const restored=JSON.parse(await readFile(join(dir,'copy.json'),'utf8'));
  for(const [key,value] of Object.entries(restored)){
    await db.set('restore:'+key,value);
    assert.deepEqual(await db.get('restore:'+key),copy[key]);
  }
  console.log('Redis OK · 5 doubles écritures, conflit 409, journal, relecture des 5 blocs restaurés');
  const now=Date.now();
  await db.set('bulletin:v2',{slot:Math.floor(now/1800000),checked:now,lastSuccess:now,temporary:false,
    report:{date:'2020-12-27',closed:[],open:[]}});
  delete process.env.BARIOZ_MODE;
  const times=[];
  commands=0;
  for(let i=0;i<20;i++){
    const start=performance.now();
    const res=await req('GET','/public');
    assert.equal(res.status,200);
    times.push(performance.now()-start);
  }
  times.sort((a,b)=>a-b);
  console.log('Redis local via redis-cli · commandes par lecture',commands/20,'p50',times[9].toFixed(1),'p95',times[18].toFixed(1),'ms');
  assert.equal(commands,80);
}finally{server.kill()}

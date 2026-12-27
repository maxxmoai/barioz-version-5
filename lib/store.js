// Stockage clé/valeur sans dépendance.
//  - production : Redis REST (Upstash / Vercel Marketplace) si UPSTASH_REDIS_REST_* ou KV_REST_API_* sont définies
//  - local      : fichier data/db.json
//  - Vercel sans base : mémoire (NON persistant, signalé par /api/health)
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { AsyncLocalStorage } from 'node:async_hooks';

const mem = new Map();
let chain = Promise.resolve();

function kvEnv() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return url && token ? { url, token } : null;
}

export function storageMode() {
  if (kvEnv()) return 'kv';
  if (process.env.VERCEL) return 'memory';
  return 'file';
}

const dataFile = () => process.env.DATA_FILE || path.join(process.cwd(), 'data', 'db.json');

async function readFile() {
  try {
    return JSON.parse(await fs.readFile(dataFile(), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return {};
  }
}

async function kv(cmd) {
  const { url, token } = kvEnv();
  const r = await fetch(url, {
    signal: AbortSignal.timeout(3500),
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
  });
  if (!r.ok) throw new Error(`KV ${r.status}`);
  const response = await r.json();
  if (response.error) throw new Error('Échec de la commande de stockage');
  return response.result;
}

// Grouper les modifications et leur journal. Les lectures préalables sont
// vérifiées par Redis au moment de publier, y compris les droits du compte.
const active = new AsyncLocalStorage();
const compareAndSet = `
local n=#KEYS
for i=1,n do
  if (redis.call('GET',KEYS[i]) or '') ~= ARGV[i] then return 0 end
end
for i=1,n do
  if ARGV[n+i] ~= '' then redis.call('SET',KEYS[i],ARGV[n+i]) end
end
return 1`;

async function read(key) {
  if(storageMode()==='kv')return (await kv(['GET','barioz:'+key])) ?? '';
  const row=storageMode()==='memory'?mem.get(key):(await readFile())[key];
  return JSON.stringify(row)??'';
}
export async function get(key) {
  const tx=active.getStore();
  if(tx?.writes.has(key)) return JSON.parse(tx.writes.get(key));
  const raw=tx?.reads.get(key) ?? await read(key);
  tx?.reads.set(key,raw);
  return raw===''?undefined:JSON.parse(raw);
}
export async function set(key,value) {
  const tx=active.getStore();
  if(!tx) return transaction(async()=>{ await set(key,value); });
  if(!tx.reads.has(key))await get(key);
  tx.writes.set(key,JSON.stringify(value));
}
async function commit({reads,writes}) {
  if(!writes.size)return true;
  if(storageMode()==='kv'){
    const keys=[...reads.keys()];
    return Number(await kv(['EVAL',compareAndSet,keys.length,...keys.map(k=>'barioz:'+k),
      ...reads.values(),...keys.map(k=>writes.get(k)??'')]))===1;
  }
  if(storageMode()==='memory'){
    for(const [k,v] of writes)mem.set(k,JSON.parse(v));
  }else{
    const all=await readFile();
    for(const [k,v] of writes)all[k]=JSON.parse(v);
    await fs.mkdir(path.dirname(dataFile()),{recursive:true});
    const tmp=dataFile()+'.tmp';
    await fs.writeFile(tmp,JSON.stringify(all,null,2));
    await fs.rename(tmp,dataFile());
  }
  return true;
}
export class Conflict extends Error {}
export async function transaction(fn) {
  if(active.getStore())return fn();
  const run=async()=>{
    for(let i=0;i<4;i++){
      const tx={reads:new Map(),writes:new Map()};
      const result=await active.run(tx,fn);
      if(await commit(tx))return result;
    }
    throw new Conflict();
  };
  if(storageMode()==='kv')return run();
  const done=chain.then(run,run);
  chain=done.catch(()=>{});
  return done;
}
export async function init(key,value) {
  if(active.getStore()){await set(key,value);return value}
  if(storageMode()==='kv'){
    const result=await kv(['SET','barioz:'+key,JSON.stringify(value),'NX']);
    return result?value:get(key);
  }
  return transaction(async()=>{const v=await get(key);if(v!==undefined)return v;await set(key,value);return value});
}
const counters=new Map();
export async function attempts(id) {
  if(storageMode()==='kv'){
    const script="local v=redis.call('INCR',KEYS[1]); if v==1 then redis.call('EXPIRE',KEYS[1],900) end; return v";
    return Number(await kv(['EVAL',script,1,'barioz:limit:'+id]));
  }
  const now=Date.now();
  for(const [k,s] of counters)if(s.until<=now)counters.delete(k);
  if(!counters.has(id))counters.set(id,{n:0,until:now+900000});
  return ++counters.get(id).n;
}

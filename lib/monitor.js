import {parisDay} from '../src/assets/js/access.js';
import {bulletin} from './bulletin.js';

export function diagnose(b,scheduledAt,now=Date.now()){
  const today=parisDay(now);
  const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Paris',hour:'2-digit',hourCycle:'h23'}).format(now));
  const month=Number(today.slice(5,7));
  const required=(month>=12||month<=3)&&hour>=10&&hour<17;
  const collection=b.error?'source-error':!b.lastSuccess||now-b.lastSuccess>=1800000?'expired':
    b.date!==today||!b.current?'waiting-today':b.uncertain?.length?'ambiguous':'current';
  const scheduler=scheduledAt===null?'unverified':!scheduledAt||now-scheduledAt>90*60000?'missing':'recent';
  return {collection,scheduler,today,required,alert:required&&(collection!=='current'||scheduler!=='recent'),
    date:b.date,checked:b.checked,lastSuccess:b.lastSuccess,scheduledAt};
}
let remembered;
async function lastSchedule(){
  if(remembered?.until>Date.now())return remembered.schedule;
  try{
    const r=await fetch('https://api.github.com/repos/maxxmoai/barioz-version-5/actions/workflows/bulletin.yml/runs?event=schedule&per_page=2',{
      headers:{'User-Agent':'barioz-schedule-monitor'},signal:AbortSignal.timeout(3000)});
    if(!r.ok)return {at:null};
    const [last,prior]=(await r.json()).workflow_runs;
    const at=Date.parse(last?.run_started_at)||0;
    const previous=Date.parse(prior?.run_started_at);
    const schedule={at,previousGapMinutes:previous&&at?Math.round((at-previous)/60000):null};
    remembered={schedule,until:Date.now()+120000};
    return schedule;
  }catch{return {at:null}}
}
export async function monitor(){
  if(process.env.BARIOZ_MODE==='team')return {mode:'team',alert:false};
  const [report,scheduled]=await Promise.all([bulletin(),lastSchedule()]);
  const json={...diagnose(report.bulletin,scheduled.at),previousGapMinutes:scheduled.previousGapMinutes};
  if(json.alert)console.warn('Bulletin à vérifier',json);
  return json;
}

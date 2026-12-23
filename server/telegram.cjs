'use strict';
// Сповіщення в Telegram через Bot API. Токен живе лише в state.telegram на сервері.
const Core=require('../core.js');
const api=()=>process.env.SALON_TELEGRAM_API||'https://api.telegram.org';
const kinds={create:'Новий запис',move:'Перенесення запису',cancel:'Скасування запису',schedule:'Зміни графіка',request:'Заявка з сайту'};
const defaults=()=>({enabled:false,token:'',chat:'',events:{create:true,move:true,cancel:true,schedule:true,request:true}});
const tokenOK=x=>typeof x==='string'&&/^\d{5,15}:[\w-]{20,60}$/.test(x);
const chatOK=x=>typeof x==='string'&&/^(-?\d{5,20}|@[A-Za-z]\w{4,31})$/.test(x);
const fmtDate=d=>d.split('-').reverse().join('.');
// Лише ім'я клієнта, послуга, час і майстер: без телефонів і нотаток.
function describe(a,data){
 const who=data.clients.find(c=>c.id===a.clientId)?.name||'клієнт',master=data.staff.find(m=>m.id===a.staffId)?.name||'?';
 return who+', '+a.serviceName+', '+fmtDate(a.date)+' '+Core.time(a.start)+', майстер: '+master;
}
// Повертає [{kind,staffIds,text}] для змін між двома станами даних.
function events(prev,next){
 const out=[],old=new Map(prev.bookings.map(a=>[a.id,a]));
 for(const a of next.bookings){
  const o=old.get(a.id);
  if(!o){if(Core.active(a))out.push({kind:'create',staffIds:[a.staffId],text:'🆕 Новий запис: '+describe(a,next)});continue}
  if(Core.active(o)&&a.status==='cancelled')out.push({kind:'cancel',staffIds:[a.staffId],text:'❌ Запис скасовано: '+describe(o,next)});
  else if(Core.active(o)&&Core.active(a)&&['date','start','staffId'].some(k=>o[k]!==a[k]))out.push({kind:'move',staffIds:[...new Set([o.staffId,a.staffId])],text:'🔁 Запис перенесено: було '+fmtDate(o.date)+' '+Core.time(o.start)+', майстер: '+(prev.staff.find(m=>m.id===o.staffId)?.name||'?')+'. Тепер: '+describe(a,next)});
 }
 const asked=new Set((prev.tasks||[]).map(x=>x.id));
 for(const x of next.tasks||[])if(x.kind==='request'&&!x.done&&!asked.has(x.id))out.push({kind:'request',staffIds:[],text:'📝 Нова заявка з сайту: '+[x.name,next.services.find(v=>v.id===x.serviceId)?.name,x.want&&fmtDate(x.want),next.staff.find(m=>m.id===x.staffId)?.name].filter(Boolean).join(', ')});
 const was=new Map(prev.staff.map(m=>[m.id,m]));
 for(const m of next.staff){const o=was.get(m.id);if(o&&JSON.stringify([o.week,o.overrides])!==JSON.stringify([m.week,m.overrides]))out.push({kind:'schedule',staffIds:[m.id],text:'🗓 Змінено графік: '+m.name})}
 return out;
}
async function send(token,chat,text){
 const r=await fetch(api()+'/bot'+token+'/sendMessage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:chat,text}),signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Object.assign(Error('Telegram: '+r.status),{status:r.status});
}
// Ніколи не кидає: збій Telegram не має ламати збереження. У лог іде лише код, без токена й адрес.
async function notify(cfg,prev,next){
 try{
  if(!cfg?.enabled||!cfg.token)return;
  const jobs=[];
  for(const e of events(prev,next)){
   if(!cfg.events[e.kind])continue;
   const to=new Set(cfg.chat?[cfg.chat]:[]);
   for(const id of e.staffIds){const c=next.staff.find(m=>m.id===id)?.tgChat;if(c)to.add(c)}
   for(const c of to)jobs.push([c,e.text]);
  }
  await Promise.allSettled(jobs.slice(0,40).map(([c,t])=>send(cfg.token,c,t).catch(er=>console.error('Telegram:',er.status||er.code||er.name))));
 }catch(er){console.error('Telegram:',er.code||er.name)}
}
// Те, що можна віддати в браузер: без токена.
const publicConfig=c=>({enabled:c.enabled,hasToken:Boolean(c.token),chat:c.chat,events:c.events});
function merge(cur,b){
 if(!b||typeof b!=='object')return null;
 const token=b.clearToken?'':b.token?String(b.token).trim():cur.token,chat=String(b.chat||'').trim();
 if(b.token&&!tokenOK(token)||chat&&!chatOK(chat)||!b.events||typeof b.events!=='object')return null;
 return {enabled:Boolean(b.enabled)&&Boolean(token),token,chat,events:Object.fromEntries(Object.keys(kinds).map(k=>[k,Boolean(b.events[k])]))};
}
module.exports={defaults,events,notify,send,publicConfig,merge,kinds,tokenOK,chatOK};

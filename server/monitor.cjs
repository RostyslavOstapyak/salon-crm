'use strict';
// Стеження за розміром бази й швидкістю відповідей. Налаштування живуть у state.telemetry, заміри в пам'яті.
const {chatOK}=require('./telegram.cjs');
const DAY=86400000,WINDOW=50,MIN_SAMPLES=20;
// Сервер приймає базу до 64 МБ, тому попереджаємо раніше.
const defaults=()=>({chat:'',limitMB:30,limitMs:1500,actions:true,alerts:{}});
const times=[];
const sample=ms=>{times.push(ms);if(times.length>WINDOW)times.shift()};
const average=()=>times.length?Math.round(times.reduce((a,b)=>a+b,0)/times.length):0;
const samples=()=>times.length;
const over=(c,s)=>({size:s.size>c.limitMB*1048576,slow:s.samples>=MIN_SAMPLES&&s.avgMs>c.limitMs});
// Яке попередження пора слати: не частіше разу на добу на кожну подію.
const due=(c,s,now)=>Object.entries(over(c,s)).filter(([k,v])=>v&&now-(c.alerts[k]||0)>=DAY).map(([k])=>k);
const mb=n=>(n/1048576).toFixed(2);
const text=(kind,c,s)=>'⚠️ Salon CRM: '+(kind==='size'?'база займає '+mb(s.size)+' МБ (поріг '+c.limitMB+' МБ). Записів: '+s.bookings+', клієнтів: '+s.clients+'.':'сервер відповідає повільно: у середньому '+s.avgMs+' мс (поріг '+c.limitMs+' мс).');
const clock=at=>new Date(at).toLocaleString('uk-UA',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const actionText=list=>'🔔 Salon CRM, важливі дії:\n'+list.slice(0,15).map(x=>clock(x.at)+' '+x.who+': '+x.text).join('\n')+(list.length>15?'\nі ще '+(list.length-15)+'. Усе в журналі дій.':'');
function merge(cur,b){
 const chat=String(b?.chat||'').trim(),limitMB=Number(b?.limitMB),limitMs=Number(b?.limitMs);
 if(chat&&!chatOK(chat)||!(limitMB>=0.01&&limitMB<=1000)||!(limitMs>=1&&limitMs<=60000))return null;
 return {...cur,chat,limitMB,limitMs,actions:b.actions===undefined?cur.actions:Boolean(b.actions)};
}
module.exports={defaults,sample,average,samples,over,due,text,merge,actionText,MIN_SAMPLES};

'use strict';
// Мій день і графік: власні записи за день, зміни, вікна й зарплата.
let payMonth=today().slice(0,7);
let myRange='week';
// Вікна між записами в межах зміни (без перерви): від 15 хвилин.
function gaps(w,list){
 const busy=list.map(a=>({from:a.start,to:a.start+a.duration})).concat(w.pause?[w.pause]:[]).sort((x,y)=>x.from-y.from),out=[];let at=w.from;
 for(const r of busy){if(r.from-at>=15)out.push({from:at,to:r.from});at=Math.max(at,r.to)}
 if(w.to-at>=15)out.push({from:at,to:w.to});return out;
}
function myDay(id,now){
 const w=C.staffShift(S,id,now),list=S.bookings.filter(a=>a.staffId===id&&a.date===now&&a.status!=='cancelled').sort((a,b)=>a.start-b.start),clash=C.impacted(S);
 const clock=new Date(),mins=clock.getHours()*60+clock.getMinutes(),next=list.find(a=>C.active(a)&&a.start+a.duration>mins);
 const who=a=>(can('clientView')?esc(nameOf(S.clients,a.clientId))+(find(S.clients,a.clientId)?.phone?' · <a href="tel:'+esc(find(S.clients,a.clientId).phone)+'">'+esc(C.telShow(find(S.clients,a.clientId).phone))+'</a>':''):'Клієнт')+' · '+esc(a.serviceName);
 const btns=a=>C.active(a)?'<span class="my-acts">'+b('Виконано','set-status',a.id+'|done','primary')+b('Не прийшов','set-status',a.id+'|noshow')+'</span>':'';
 const row=a=>'<div class="my-visit"><strong>'+C.time(a.start)+'–'+C.time(a.start+a.duration)+'</strong><span>'+who(a)+'</span>'+(clash.some(x=>x.id===a.id)?'<span class="badge bad">конфлікт</span>':status(a))+btns(a)+'</div>';
 const free=w?gaps(w,list).map(g=>'<div class="my-gap">Вікно '+C.time(g.from)+'–'+C.time(g.to)+'</div>'):[];
 const mix=list.map(a=>({t:a.start,h:row(a)})).concat(free.length?gaps(w,list).map((g,i)=>({t:g.from,h:free[i]})):[]).sort((x,y)=>x.t-y.t).map(x=>x.h).join('');
 const top=next?'<div class="my-next"><small>Наступний запис</small><strong>'+C.time(next.start)+' · '+who(next)+'</strong></div>':'';
 return panel('<h2>Мій день · '+esc(dayShort(now))+'</h2>'+(w?'<p class="sub">Зміна '+times(w)+(w.pause?', перерва '+times(w.pause):'')+'</p>':'<p class="sub">Сьогодні '+(C.absenceOf(S,id,now).toLowerCase()||'вихідний')+'.</p>')+top+(mix||empty('Записів на сьогодні немає.')));
}
function cabinet(){
 const id=window.SalonServer.user.card,m=find(S.staff,id),now=today();
 let total=0;
 const n=myRange==='week'?7:new Date(Number(picked.slice(0,4)),Number(picked.slice(5,7)),0).getDate(),first=myRange==='week'?monday(picked):picked.slice(0,7)+'-01';
 const days=Array.from({length:n},(_,i)=>C.add(first,i)).map(d=>{
  const w=C.staffShift(S,id,d),exc=m&&Object.hasOwn(m.overrides||{},d);
  if(w)total+=C.shiftMinutes(w);
  return '<div class="my-day'+(d===now?' today':'')+'"><div class="my-shift"><strong>'+esc(dayShort(d))+'</strong><span>'+(w?times(w)+(w.pause?' <small>перерва '+times(w.pause)+'</small>':''):'<small>'+(C.absenceOf(S,id,d).toLowerCase()||'вихідний')+'</small>')+(exc?' <small class="tag">разово</small>':'')+'</span></div></div>';
 }).join('');
 const month='<div class="month-nav"><button type="button" class="btn" data-act="pay-prev" aria-label="Попередній місяць">‹</button><strong aria-live="polite">'+esc(monthName(payMonth))+'</strong><button type="button" class="btn" data-act="pay-next" aria-label="Наступний місяць"'+(payMonth<now.slice(0,7)?'':' disabled')+'>›</button></div>';
 const tabs=b('Тиждень','my-range','week',myRange==='week'?'primary':'')+b('Місяць','my-range','month',myRange==='month'?'primary':'');
 return head('Мій день',esc(m?.name||'')+': записи, графік та зарплата.')+myDay(id,now)+panel('<div class="line team-line"><h2>Мій графік · '+hoursText(total)+'</h2>'+tabs+'<div class="controls">'+b('‹','my-step','-1','icon-btn')+b('›','my-step','1','icon-btn')+b('Сьогодні','today')+'<span class="range-label">'+(myRange==='week'?weekLabel():esc(monthName(picked.slice(0,7))))+'</span></div>'+'</div>'+days)+panel('<div class="line"><h2>Зарплата</h2>'+month+'</div><div id="my-pay">'+empty('Завантаження…')+'</div>');
}
// The server computes the pay, so rates of other people never reach this page.
async function mountPay(){
 const box=$('#my-pay');let html;
 try{
  const {pay:x}=await window.SalonServer.pay(payMonth);
  const line=(label,how,sum,cls='')=>'<div class="eco-line '+cls+'"><span>'+label+'</span><span>'+how+'</span><strong>'+fmt(sum)+'</strong></div>';
  html=!x?empty('За цей місяць нарахувань немає.'):line('За години',hoursText(x.minutes)+(x.rateMixed?', ставка змінювалась':x.rate?' × '+fmt(x.rate)+'/год':', ставки немає'),x.base)+(x.role==='master'?line('За послуги',x.percent||x.percentMixed?(x.percentMixed?'відсоток змінювався, від ':x.percent+'% від ')+fmt(x.revenue)+' · завершено: '+x.count:'відсотка немає',x.share):'')+line(payMonth===today().slice(0,7)?'Нараховано':'До виплати','',x.pay,'total');
 }catch(e){html=empty(esc(e.message))}
 box.innerHTML=html;
}
Object.assign(actions,{
 'my-step':v=>{picked=myRange==='week'?C.add(picked,7*v):C.monthShift(picked.slice(0,7),Number(v))+'-01';render()},
 'my-range':v=>{myRange=v;render()},
 'pay-prev':()=>{payMonth=C.monthShift(payMonth,-1);render()},
 'pay-next':()=>{payMonth=C.monthShift(payMonth,1);render()}
});

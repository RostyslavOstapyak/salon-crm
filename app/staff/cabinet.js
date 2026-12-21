'use strict';
// Мій кабінет: власні зміни, години, записи й зарплата.
let payMonth=today().slice(0,7);
function cabinet(){
 const id=window.SalonServer.user.card,m=find(S.staff,id),now=today(),clash=C.impacted(S);
 let total=0;
 const days=Array.from({length:7},(_,i)=>C.add(monday(picked),i)).map(d=>{
  const w=C.staffShift(S,id,d),list=S.bookings.filter(a=>a.staffId===id&&a.date===d&&a.status!=='cancelled').sort((a,b)=>a.start-b.start);
  if(w)total+=C.shiftMinutes(w);
  const rows=list.map(a=>{const tag=can('bookView')?'button type="button" data-act="edit-book" data-id="'+esc(a.id)+'"':'div';return '<'+tag+' class="my-visit"><strong>'+C.time(a.start)+'–'+C.time(a.start+a.duration)+'</strong><span>'+esc(nameOf(S.clients,a.clientId))+' · '+esc(a.serviceName)+'</span>'+(clash.some(x=>x.id===a.id)?'<span class="badge bad">конфлікт</span>':status(a))+'</'+tag.split(' ')[0]+'>'}).join('');
  return '<div class="my-day'+(d===now?' today':'')+'"><div class="my-shift"><strong>'+esc(dayShort(d))+'</strong><span>'+(w?times(w)+(w.pause?' <small>перерва '+times(w.pause)+'</small>':''):'<small>вихідний</small>')+'</span></div>'+rows+'</div>';
 }).join('');
 const month='<div class="month-nav"><button type="button" class="btn" data-act="pay-prev" aria-label="Попередній місяць">‹</button><strong aria-live="polite">'+esc(monthName(payMonth))+'</strong><button type="button" class="btn" data-act="pay-next" aria-label="Наступний місяць"'+(payMonth<now.slice(0,7)?'':' disabled')+'>›</button></div>';
 return head('Мій кабінет',esc(m?.name||'')+': зміни, записи та зарплата.')+panel('<div class="line"><h2>Зарплата</h2>'+month+'</div><div id="my-pay">'+empty('Завантаження…')+'</div>')+panel('<div class="line team-line"><h2>Тиждень · '+hoursText(total)+'</h2>'+teamNav()+'</div>'+days);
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
 'pay-prev':()=>{payMonth=C.monthShift(payMonth,-1);render()},
 'pay-next':()=>{payMonth=C.monthShift(payMonth,1);render()}
});

'use strict';
// Звіт за період: показники, співробітники, послуги, графік по днях і CSV.
let repOpen=false,repKind='month',repFrom='',repTo='';
const repKinds={week:'Тиждень',month:'Місяць',own:'Свій період'};
function repRange(){
 const t=today();
 if(repKind==='own')return [repFrom,repTo];
 if(repKind==='week'){const from=C.add(t,-C.day(t));return [from,C.add(from,6)]}
 return [t.slice(0,8)+'01',C.monthDays(t.slice(0,7)).at(-1)];
}
const repProblem=(from,to)=>!C.dateOK(from)||!C.dateOK(to)||from>to?'Вкажіть коректний період.':C.add(from,C.reportMaxDays-1)<to?'Період не довший за '+C.reportMaxDays+' днів.':'';
function reportBody(){
 const [from,to]=repRange(),kinds='<div class="actions" role="group" aria-label="Період звіту">'+Object.entries(repKinds).map(([k,l])=>'<button type="button" class="btn" data-act="rep-kind" data-id="'+k+'" aria-pressed="'+(k===repKind)+'">'+l+'</button>').join('')+'</div>';
 const own=repKind==='own'?'<div class="form-grid rep-range">'+field('З',input('rep-from','date',from))+field('По',input('rep-to','date',to))+'</div>':'';
 const problem=repProblem(from,to);
 if(problem)return kinds+own+'<div class="error" role="alert">'+problem+'</div>';
 const r=C.report(S,from,to,today()),stat=(l,v)=>'<div class="eco-stat"><span>'+l+'</span><strong>'+v+'</strong></div>';
 const list=(title,rows)=>'<h3>'+title+'</h3>'+(rows.length?rows.map(([name,sub,sum])=>'<div class="entry"><div class="entry-data"><strong>'+esc(name)+'</strong><p class="sub">'+esc(sub)+'</p></div><strong>'+fmt(sum)+'</strong></div>').join(''):empty('Немає даних за цей період.'));
 const max=Math.max(1,...r.days.map(d=>d.revenue));
 const chart='<h3>Виторг по днях</h3><div class="rep-chart" role="img" aria-label="Виторг по днях, найбільше '+esc(fmt(Math.max(...r.days.map(d=>d.revenue))))+'">'+r.days.map(d=>'<i style="height:'+(d.revenue*100/max)+'%" title="'+esc(shortDate(d.date)+': '+fmt(d.revenue))+'"></i>').join('')+'</div><div class="line sub"><span>'+shortDate(from)+'</span><span>найбільше за день: '+fmt(Math.max(...r.days.map(d=>d.revenue)))+'</span><span>'+shortDate(to)+'</span></div>';
 const rate=x=>x.rates.join(' / ')+' грн/год';
 return kinds+own+'<div class="eco-stats">'+stat('Виторг',fmt(r.revenue))+stat('Візити',r.visits)+stat('Середній чек',r.visits?fmt(r.avg):'—')+stat('Неявки',r.noshow+'%')+stat('Скасування',r.cancelled+'%')+stat('Нові клієнти',r.newClients)+stat('Повторні клієнти',r.repeatClients)+'</div>'+chart+
  list('Співробітники',r.staff.map(x=>[x.name,[hoursText(x.minutes),'ставка '+rate(x),x.role==='master'&&x.percents.join(' / ')+'%',x.role==='master'&&C.plural(x.count,['візит','візити','візитів']),'до виплати'].filter(Boolean).join(' · '),x.pay]))+
  list('Послуги',r.services.map(x=>[x.name,C.plural(x.count,['раз','рази','разів']),x.sum]))+
  '<div class="actions">'+b('Експорт CSV','rep-csv','','primary')+'</div>';
}
const reportPanel=()=>panel('<h2><button type="button" class="eco-toggle" data-act="rep-open" aria-expanded="'+repOpen+'"><span class="chev" aria-hidden="true">▸</span>Звіт за період</button></h2>'+(repOpen?reportBody():''),'rep');
Object.assign(actions,{
 'rep-open':()=>{repOpen=!repOpen;render()},
 'rep-kind':v=>{if(v==='own'&&repKind!=='own')[repFrom,repTo]=repRange();repKind=v;render()},
 'rep-csv':async()=>{
  if(!can('economy'))throw Error('Недостатньо прав.');
  const [from,to]=repRange(),problem=repProblem(from,to);if(problem)throw Error(problem);
  // На сервері файл будує сам сервер і перевіряє право.
  const csv=window.SalonServer?(await window.SalonServer.api('/api/report?from='+from+'&to='+to)).csv:C.reportCSV(C.report(S,from,to,today()));
  const u=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),l=document.createElement('a');l.href=u;l.download='salon-report-'+from+'_'+to+'.csv';l.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
 }
});
document.addEventListener('change',e=>{if(e.target.name==='rep-from'){repFrom=e.target.value;render()}else if(e.target.name==='rep-to'){repTo=e.target.value;render()}});

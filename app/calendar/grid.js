'use strict';
// Сітки календаря: тиждень і день.
// Що показати на картці, вирішує власник; телефон і ціну бачать лише ті, хто має до них доступ.
const cardExtra=a=>{const on=C.cardFieldsOf(S),c=find(S.clients,a.clientId),o=[];
 if(on.includes('service'))o.push(a.serviceName);
 if(on.includes('price')&&(can('serviceView')||can('economy')))o.push(fmt(C.due(a)));
 if(on.includes('phone')&&can('clientView')&&c?.phone)o.push(C.telShow(c.phone));
 if(on.includes('note')&&a.note)o.push(a.note);
 return o};
const statusMark=a=>a.status!=='done'&&C.cardFieldsOf(S).includes('status')?'<i class="mark" title="'+esc(C.statuses[a.status])+'">'+({booked:'○',confirmed:'●'}[a.status]||'')+'</i> ':'';
// A finished visit always carries one word; a past visit nobody closed looks different.
const doneTag=a=>(a.online?'<em class="done-tag web-tag" title="Записано з сайту">Онлайн</em>':'')+(a.status==='done'?'<em class="done-tag">Завершено</em>':'');
const pastClass=a=>C.active(a)&&(a.date<today()||a.date===today()&&a.start+a.duration<=nowMinutes())?' past open-past':'';
// Накладені записи стоять поруч, щоб обидва було видно.
function sideBySide(list){
 const out=new Map();let group=[],ends=[],end=0;
 const flush=()=>{if(ends.length>1)for(const [a,c] of group)out.set(a.id,'left:'+c*100/ends.length+'%;right:auto;width:'+100/ends.length+'%;');group=[];ends=[]};
 for(const a of [...list].sort((x,y)=>x.start-y.start)){
  if(a.start>=end)flush();
  let c=ends.findIndex(t=>t<=a.start);if(c<0)c=ends.length;
  ends[c]=a.start+a.duration;end=Math.max(end,ends[c]);group.push([a,c]);
 }
 flush();return out;
}
function weekGrid(staff){
 const days=Array.from({length:7},(_,i)=>C.add(monday(picked),i)),bad=new Set(C.impacted(S).map(a=>a.id)),ids=new Set(staff.map(x=>x.id));
 const visible=S.bookings.filter(a=>days.includes(a.date)&&ids.has(a.staffId)&&C.occupies(a)),hs=days.map(d=>C.venue(S,d)).filter(Boolean);
 let from=hs.length?Math.floor(Math.min(...hs.map(h=>h.from))/60)*60:540,to=hs.length?Math.ceil(Math.max(...hs.map(h=>h.to))/60)*60:1140;
 if(visible.length){from=Math.min(from,...visible.map(a=>Math.floor(a.start/60)*60));to=Math.max(to,...visible.map(a=>Math.ceil((a.start+a.duration)/60)*60))}
 const size=n=>'calc('+n+'*var(--minute))',pos=(x,z=0)=>'top:'+size(x-from)+';'+(z?'height:'+size(z-x)+';':'');
 let labels='',heads='',tracks='';
 for(let n=from;n<to;n+=60)labels+='<time style="'+pos(n)+'">'+C.time(n)+'</time>';
 for(const d of days){
  const n=visible.filter(a=>a.date===d).length;
  heads+='<button type="button" class="cal-head day-head'+(d===today()?' today':'')+'" data-act="open-day" data-id="'+d+'"><span>'+C.DAYS[C.day(d)]+' '+d.slice(8)+'.'+d.slice(5,7)+'</span><span class="sub">'+(C.venue(S,d)?C.plural(n,['запис','записи','записів']):'Салон зачинено')+'</span></button>';
  tracks+='<div class="day-track">'+staff.filter(m=>present(m,d)).map(m=>'<div class="lane" data-m="'+esc(m.id)+'" data-d="'+d+'">'+laneBands(m,d,from,to,pos)+visible.filter(a=>a.date===d&&a.staffId===m.id).map((a,_,own)=>'<button type="button" class="appt week-appt '+esc(a.status)+pastClass(a)+(bad.has(a.id)?' clash':'')+'" data-act="edit-book" '+moveAttr(a)+' data-id="'+esc(a.id)+'" title="'+esc([m.name,C.time(a.start),nameOf(S.clients,a.clientId),...cardExtra(a)].join(' · '))+'" style="'+pos(a.start,a.start+a.duration)+(sideBySide(own).get(a.id)||'')+'border-left-color:'+m.color+'">'+doneTag(a)+'<strong>'+statusMark(a)+C.time(a.start)+'</strong><small>'+esc(nameOf(S.clients,a.clientId))+'</small><small>'+esc(m.name.split(' ')[0])+'</small>'+cardExtra(a).map(x=>'<small>'+esc(x)+'</small>').join('')+'</button>').join('')+'</div>').join('')+'</div>';
 }
 return '<div class="week-legend">'+staff.map(m=>'<span><b style="background:'+m.color+'"></b>'+esc(m.name)+'</span>').join('')+'<span class="muted">Натисніть на день, щоб відкрити його докладно.</span></div><div class="calendar-scroll cal-desktop"><div class="week-grid" style="--min:'+Math.max(700,(phone()?staff.length*46:Math.min(staff.length,4)*36)*7+62)+'px;--h:'+size(to-from)+'" data-minutes="'+(to-from)+'" data-from="'+from+'"><div class="cal-head">Час</div>'+heads+'<div class="hour-track">'+labels+'</div>'+tracks+'</div></div>';
}
function grid(staff,h,all){
 const bad=new Set(C.impacted(S).map(a=>a.id));
 let from=h?Math.floor(h.from/60)*60:540,to=h?Math.ceil(h.to/60)*60:1140;
 const visible=all.filter(C.occupies);
 if(visible.length){from=Math.min(from,...visible.map(a=>Math.floor(a.start/60)*60));to=Math.max(to,...visible.map(a=>Math.ceil((a.start+a.duration)/60)*60))}
 const size=n=>'calc('+n+'*var(--minute))',pos=(a,z=0)=>'top:'+size(a-from)+';'+(z?'height:'+size(z-a)+';':'');
 let labels='';for(let n=from;n<to;n+=60)labels+='<time style="'+pos(n)+'">'+C.time(n)+'</time>';
 let heads='',tracks='';
 for(const m of staff){
  const seg=C.segments(S,m.id,picked),off=!seg.length;
  heads+='<div class="cal-head staff-head" data-col="'+esc(m.id)+'"><span class="dot" style="background:'+m.color+'"></span> '+esc(m.name)+(off?'<span class="sub">'+(C.absenceOf(S,m.id,picked)||'Не працює')+'</span>':'')+'</div>';
  let cells='';
  const bands=laneBands(m,picked,from,to,pos);
  // На телефоні клітинка 30 хв (45px для пальця) і починається з першої вільної чверті.
  const step=phone()?30:15;let next=0;
  if(can('bookEdit')&&ownCard(m.id)&&!m.left)for(const v of seg)for(let n=Math.ceil(v.from/15)*15;n<v.to;n+=15){if(n>=next&&!C.slotProblem(S,{date:picked,staffId:m.id,start:n,duration:Math.min(15,v.to-n)})&&(next=n+step))cells+='<button type="button" class="cell" data-act="slot" data-id="'+esc(m.id+'|'+n)+'" aria-label="'+esc(m.name+' '+C.time(n))+'" style="'+pos(n,Math.min(n+step,v.to))+'">+ '+C.time(n)+'</button>'}
  const bookings=visible.filter(a=>a.staffId===m.id).map((a,_,own)=>'<button type="button" class="appt '+esc(a.status)+pastClass(a)+(bad.has(a.id)?' clash':'')+'" data-act="edit-book" '+moveAttr(a)+' data-id="'+esc(a.id)+'" title="'+esc([C.time(a.start),nameOf(S.clients,a.clientId),...cardExtra(a)].join(' · '))+'" style="'+pos(a.start,a.start+a.duration)+(sideBySide(own).get(a.id)||'')+'"><strong>'+statusMark(a)+esc(nameOf(S.clients,a.clientId))+'</strong>'+doneTag(a)+'<small>'+C.time(a.start)+'–'+C.time(a.start+a.duration)+cardExtra(a).map(x=>' · '+esc(x)).join('')+'</small></button>').join('');
  tracks+='<div class="staff-track" data-m="'+esc(m.id)+'" data-d="'+picked+'">'+bands+cells+bookings+'</div>';
 }
 return '<div class="calendar-scroll cal-desktop"><div class="calendar-grid" style="--cols:'+staff.length+';--min:'+Math.max(280,staff.length*145+62)+'px;--h:'+size(to-from)+'" data-minutes="'+(to-from)+'" data-from="'+from+'"><div class="cal-head">Час</div>'+heads+'<div class="hour-track">'+labels+'</div>'+tracks+'</div></div>';
}

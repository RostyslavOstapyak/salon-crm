'use strict';
// Сітки календаря: тиждень і день.
function weekGrid(staff){
 const days=Array.from({length:7},(_,i)=>C.add(monday(picked),i)),bad=new Set(C.impacted(S).map(a=>a.id)),ids=new Set(staff.map(x=>x.id));
 const visible=S.bookings.filter(a=>days.includes(a.date)&&ids.has(a.staffId)&&C.occupies(a)),hs=days.map(d=>C.venue(S,d)).filter(Boolean);
 let from=hs.length?Math.floor(Math.min(...hs.map(h=>h.from))/60)*60:540,to=hs.length?Math.ceil(Math.max(...hs.map(h=>h.to))/60)*60:1140;
 if(visible.length){from=Math.min(from,...visible.map(a=>Math.floor(a.start/60)*60));to=Math.max(to,...visible.map(a=>Math.ceil((a.start+a.duration)/60)*60))}
 ({from,to}=includeNow({from,to},days.includes(today())));
 const size=n=>'calc('+n+'*var(--minute))',pos=(x,z=0)=>'top:'+size(x-from)+';'+(z?'height:'+size(z-x)+';':'');
 let labels='',heads='',tracks='';
 for(let n=from;n<to;n+=60)labels+='<time style="'+pos(n)+'">'+C.time(n)+'</time>';
 for(const d of days){
  const n=visible.filter(a=>a.date===d).length;
  heads+='<button type="button" class="cal-head day-head'+(d===today()?' today':'')+'" data-act="open-day" data-id="'+d+'"><span>'+C.DAYS[C.day(d)]+' '+d.slice(8)+'.'+d.slice(5,7)+'</span><span class="sub">'+(C.venue(S,d)?n+' '+(n===1?'запис':'записів'):'Салон зачинено')+'</span></button>';
  tracks+='<div class="day-track">'+staff.filter(m=>present(m,d)).map(m=>'<div class="lane" data-m="'+esc(m.id)+'" data-d="'+d+'">'+laneBands(m,d,from,to,pos)+visible.filter(a=>a.date===d&&a.staffId===m.id).map(a=>'<button type="button" class="appt week-appt '+esc(a.status)+(bad.has(a.id)?' clash':'')+'" data-act="edit-book" '+moveAttr(a)+' data-id="'+esc(a.id)+'" title="'+esc(m.name+' · '+C.time(a.start)+' · '+nameOf(S.clients,a.clientId)+' · '+a.serviceName)+'" style="'+pos(a.start,a.start+a.duration)+'border-left-color:'+m.color+'"><strong>'+C.time(a.start)+'</strong><small>'+esc(nameOf(S.clients,a.clientId))+'</small></button>').join('')+'</div>').join('')+'</div>';
 }
 return '<div class="week-legend">'+staff.map(m=>'<span><b style="background:'+m.color+'"></b>'+esc(m.name)+'</span>').join('')+'<span class="muted">Натисніть на день, щоб відкрити його докладно.</span></div><div class="calendar-scroll cal-desktop"><div class="week-grid" style="--min:'+Math.max(700,staff.length*7*52+62)+'px;--h:'+size(to-from)+'" data-minutes="'+(to-from)+'" data-from="'+from+'"><div class="cal-head">Час</div>'+heads+'<div class="hour-track">'+labels+'</div>'+tracks+'</div></div>';
}
function grid(staff,h,all){
 const bad=new Set(C.impacted(S).map(a=>a.id));
 let from=h?Math.floor(h.from/60)*60:540,to=h?Math.ceil(h.to/60)*60:1140;
 const visible=all.filter(C.occupies);
 if(visible.length){from=Math.min(from,...visible.map(a=>Math.floor(a.start/60)*60));to=Math.max(to,...visible.map(a=>Math.ceil((a.start+a.duration)/60)*60))}
 ({from,to}=includeNow({from,to},picked===today()));
 const size=n=>'calc('+n+'*var(--minute))',pos=(a,z=0)=>'top:'+size(a-from)+';'+(z?'height:'+size(z-a)+';':'');
 let labels='';for(let n=from;n<to;n+=60)labels+='<time style="'+pos(n)+'">'+C.time(n)+'</time>';
 let heads='',tracks='';
 for(const m of staff){
  const seg=C.segments(S,m.id,picked),z=C.loadFor(S,m.id,picked);
  heads+='<div class="cal-head staff-head" data-col="'+esc(m.id)+'"'+(z.percent===null?'':' title="'+z.used+' із '+z.cap+' хв"')+'><span class="dot" style="background:'+m.color+'"></span> '+esc(m.name)+'<span class="sub">'+(z.percent===null?'Не працює':'Зайнято '+z.percent+'%')+'</span>'+(z.percent===null?'':'<span class="load"><i style="width:'+Math.min(100,z.percent)+'%;background:'+m.color+'"></i></span>')+'</div>';
  let cells='';
  const bands=laneBands(m,picked,from,to,pos);
  if(can('bookEdit')&&ownCard(m.id)&&!m.left)for(const v of seg)for(let n=Math.ceil(v.from/15)*15;n<v.to;n+=15){if(!C.slotProblem(S,{date:picked,staffId:m.id,start:n,duration:Math.min(15,v.to-n)}))cells+='<button type="button" class="cell" data-act="slot" data-id="'+esc(m.id+'|'+n)+'" aria-label="'+esc(m.name+' '+C.time(n))+'" style="'+pos(n,Math.min(n+15,v.to))+'">+ '+C.time(n)+'</button>'}
  const bookings=visible.filter(a=>a.staffId===m.id).map(a=>'<button type="button" class="appt '+esc(a.status)+(bad.has(a.id)?' clash':'')+'" data-act="edit-book" '+moveAttr(a)+' data-id="'+esc(a.id)+'" title="'+esc(C.time(a.start)+' · '+nameOf(S.clients,a.clientId)+' · '+a.serviceName)+'" style="'+pos(a.start,a.start+a.duration)+'"><strong>'+esc(nameOf(S.clients,a.clientId))+'</strong><small>'+C.time(a.start)+'–'+C.time(a.start+a.duration)+' · '+esc(a.serviceName)+'</small></button>').join('');
  tracks+='<div class="staff-track" data-m="'+esc(m.id)+'" data-d="'+picked+'">'+bands+cells+bookings+'</div>';
 }
 return '<div class="calendar-scroll cal-desktop"><div class="calendar-grid" style="--cols:'+staff.length+';--min:'+Math.max(280,staff.length*145+62)+'px;--h:'+size(to-from)+'" data-minutes="'+(to-from)+'" data-from="'+from+'"><div class="cal-head">Час</div>'+heads+'<div class="hour-track">'+labels+'</div>'+tracks+'</div></div>';
}

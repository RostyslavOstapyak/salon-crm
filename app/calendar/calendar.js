'use strict';
// Календар: день, тиждень, лінія поточного часу.
let calView='day';
// A dismissed master keeps a column after dismissal only while a booking there must be moved.
const present=(m,d)=>!m.left||d<=m.left||S.bookings.some(a=>a.staffId===m.id&&a.date===d&&C.occupies(a));
const monday=d=>C.add(d,-C.day(d));
const step=()=>page()==='calendar'&&calView==='day'?1:7;
// Stretch the day to the window height; the CSS minimum keeps short windows readable.
function fitCalendar(){
 const g=$('.calendar-grid,.week-grid');if(!g||!g.offsetParent)return;
 const top=g.querySelector('.hour-track').getBoundingClientRect().top+scrollY,spare=innerHeight-top-parseFloat(getComputedStyle(app).paddingBottom)-2;
 g.style.setProperty('--minute',Math.max(1.05,spare/g.dataset.minutes)+'px');
}
// Red line at the current time: in the day view across every master, in the week view in today's column.
const nowMinutes=()=>{const t=new Date();return t.getHours()*60+t.getMinutes()};
function includeNow(range,visibleDay){if(!visibleDay)return range;const m=nowMinutes();return {from:Math.min(range.from,Math.floor(m/60)*60),to:Math.max(range.to,Math.ceil((m+1)/60)*60)}}
function nowLine(reveal=false){
 document.querySelectorAll('.now-line').forEach(e=>e.remove());
 const g=$('.calendar-grid,.week-grid');if(!g||!g.dataset.from)return;
 const m=nowMinutes(),from=+g.dataset.from;
 if(m<from||m>from+ +g.dataset.minutes)return;
 const mark=label=>{const e=document.createElement('div');e.className='now-line';e.style.top='calc('+(m-from)+'*var(--minute))';if(label)e.innerHTML='<span>'+C.time(m)+'</span>';return e};
 let tracks;
 if(g.classList.contains('calendar-grid')){if(picked!==today())return;tracks=[...g.querySelectorAll('.staff-track')]}
 else{const k=Array.from({length:7},(_,j)=>C.add(monday(picked),j)).indexOf(today());if(k<0)return;tracks=[g.querySelectorAll('.day-track')[k]];if(reveal){const box=g.parentElement;box.scrollLeft=tracks[0].offsetLeft-(box.clientWidth-tracks[0].offsetWidth)/2}}
 tracks.forEach(x=>x.append(mark()));g.querySelector('.hour-track').append(mark(true));
}
function bookingEntry(a){return '<div class="entry"><div class="entry-data"><strong>'+C.time(a.start)+' · '+esc(nameOf(S.clients,a.clientId))+'</strong><p class="sub">'+esc(a.serviceName)+' · '+esc(nameOf(S.staff,a.staffId))+' · '+a.duration+' хв</p></div><div class="actions">'+status(a)+b('Відкрити','edit-book',a.id,'tiny')+'</div></div>'}
function hoursSummary(){
 const runs=[];S.hours.forEach((h,i)=>{if(!h)return;const last=runs.at(-1);if(last&&last.to===i-1&&last.text===times(h))last.to=i;else runs.push({from:i,to:i,text:times(h)})});
 return runs.map(r=>C.DAYS[r.from]+(r.to>r.from?'–'+C.DAYS[r.to]:'')+' '+r.text).join(', ');
}
function steps(){
 const hours=hoursSummary(),list=[
  {done:!!hours,title:'Години салону',text:hours||'Вкажіть, коли салон відчинено.',action:'<a class="btn tiny" href="#settings">'+(hours?'Змінити':'Вказати')+'</a>',keep:true},
  {done:masters().length>0,title:'Перший майстер',text:'Його графік візьметься зі стандартної зміни, потім його можна змінити.',action:b('Додати майстра','new-staff','','primary')},
  {done:S.services.length>0,title:'Перша послуга',text:'Назва, тривалість, ціна і хто її виконує.',action:b('Додати послугу','new-service','','primary')},
  {done:S.bookings.length>0,title:'Перший запис',text:'Клієнта можна додати просто під час запису.',action:b('Створити запис','first-book','','primary')}];
 const next=list.findIndex(x=>!x.done),blank=window.SalonServer&&!S.staff.length&&!S.clients.length&&!S.bookings.length;
 return panel('<h2>Підготуйте салон до роботи</h2><ol class="steps">'+list.map((x,i)=>'<li class="step'+(x.done?' is-done':'')+'"><span class="step-mark"'+(x.done?' role="img" aria-label="Виконано">✓':' aria-hidden="true">'+(i+1))+'</span><div class="entry-data"><strong>'+x.title+'</strong><p class="sub">'+esc(x.text)+'</p></div>'+(i===next||x.keep?x.action:'')+'</li>').join('')+'</ol>'+(blank?'<p class="sub steps-demo">Хочете спершу роздивитися? '+b('Завантажити демо','server-demo','','tiny')+'</p>':''),'steps-panel');
}
function calendar(){
 const ready=masters().length&&S.services.length,intro=isOwner()&&!(ready&&S.bookings.length)?steps():'';
 if(!masters().length)return head('Календар',intro?'Кілька кроків, і можна приймати записи.':'Записи клієнтів і завантаженість команди на день.')+(intro||panel(empty(ownOnly()&&!window.SalonServer.user.card?'Ваш акаунт ще не пов’язаний із карткою працівника. Зверніться до власника.':'Власник ще не додав майстрів.')));
 const span=calView==='week'?Array.from({length:7},(_,k)=>C.add(monday(picked),k)):[picked],team=masters().filter(m=>span.some(d=>present(m,d)));
 if(filter!=='all'&&!find(team,filter))filter='all';
 const staff=team.filter(x=>filter==='all'||x.id===filter);
 const h=C.venue(S,picked), all=S.bookings.filter(a=>a.date===picked&&staff.some(x=>x.id===a.staffId)).sort((a,b)=>a.start-b.start);
 const total=staff.reduce((v,m)=>span.reduce((u,d)=>{const z=C.loadFor(S,m.id,d);return {cap:u.cap+z.cap,used:u.used+z.used}},v),{cap:0,used:0}),count=S.bookings.filter(x=>span.includes(x.date)&&staff.some(m=>m.id===x.staffId)&&C.occupies(x)).length;
 const canBook=!can('bookEdit')||S.services.length;
 return head('Календар','Записи клієнтів і завантаженість команди на день.',ready&&can('bookEdit')?b('+ Новий запис','new-book','',intro?'':'primary'):'')+moveBar()+conflictBanner()+intro+
 '<div class="toolbar"><div class="controls">'+b('‹','prev','','icon-btn')+input('picked','date',picked,'aria-label="Дата календаря"')+b('›','next','','icon-btn')+b('Сьогодні','today')+(calView==='day'?'':'<span class="range-label">'+weekLabel()+'</span>')+'</div><div class="controls">'+viewSwitch()+(calView==='team'?'':select('staffFilter',opt('all','Усі майстри',filter)+team.map(x=>opt(x.id,x.name,filter)).join('')))+'</div></div>'+
 (calView==='team'?'':'<div class="cal-info"><strong>'+esc(calView==='week'?(hoursSummary()||'зачинено'):times(h))+'</strong><span>Записів: <strong>'+count+'</strong></span><span title="'+total.used+' із '+total.cap+' доступних хв">Зайнято: <strong>'+(total.cap?Math.round(100*total.used/total.cap)+'%':'—')+'</strong></span>'+(S.demo?'<span class="mode-label">Демо-дані</span>':'')+
 '<div class="legend"><span><b></b>Вільно</span><span><b class="sw-closed"></b>Поза зміною / зачинено</span><span><b class="sw-break"></b>Перерва</span><span><b class="sw-booked"></b>Запис</span></div></div>')+
 (calView==='week'?weekGrid(staff):calView==='team'?panel('<h2>Графік команди</h2>'+teamSchedule()):grid(staff,h,all))+
 (calView==='day'&&all.some(a=>!C.occupies(a))?'<div class="cal-desktop" style="margin-top:12px">'+panel('<h2>Скасовані та неявки</h2>'+all.filter(a=>!C.occupies(a)).map(bookingEntry).join(''))+'</div>':'')+
 (!canBook&&!intro?'<p class="notice" style="margin-top:12px">Власник ще не додав послуг, тому записувати поки не можна.</p>':'')+
 (ready&&can('bookEdit')?b('+','new-book','','primary fab').replace('<button','<button aria-label="Новий запис"'):'');
}
function laneBands(m,d,from,to,pos){
 const h=C.venue(S,d),w=C.staffShift(S,m.id,d);let out='',last=from;
 const band=(x,y,pause=false)=>y>x?'<div class="cal-band'+(pause?' pause':'')+'" style="'+pos(x,y)+'">'+(pause?'Перерва':'')+'</div>':'';
 for(const v of C.segments(S,m.id,d)){out+=band(last,Math.max(last,v.from));last=v.to}
 out+=band(last,to);
 if(w&&w.pause&&h)out+=band(Math.max(from,w.pause.from,h.from),Math.min(to,w.pause.to,h.to),true);
 return out;
}
const weekLabel=()=>dayShort(monday(picked))+' – '+dayShort(C.add(monday(picked),6));
function viewSwitch(){return '<div class="seg" role="group" aria-label="Вигляд календаря">'+[['day','День'],['week','Тиждень'],['team','Графік']].map(([k,l])=>'<button type="button" class="seg-btn" data-act="view" data-id="'+k+'" aria-pressed="'+(calView===k)+'">'+l+'</button>').join('')+'</div>'}
Object.assign(actions,{
 'prev':()=>{picked=C.add(picked,-step());render()},
 'next':()=>{picked=C.add(picked,step());render()},
 'view':v=>{calView=v;render()},
 'open-day':v=>{picked=v;calView='day';render()},
 'today':()=>{picked=today();render()},
 'first-book':v=>{let m;for(let i=0;i<14&&!m;i++){const d=C.add(today(),i);m=masters().find(x=>!x.left&&S.services.some(v=>v.staffIds.includes(x.id)&&C.free(S,x.id,d,v.duration).length));if(m)picked=d}render();bookingDialog(null,m?.id||'')}
});
document.addEventListener('change',e=>{
 const n=e.target.name,v=e.target.value;
 if(n==='picked'&&C.dateOK(v)){picked=v;render()}
 if(n==='staffFilter'){filter=v;render()}
});

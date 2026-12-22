'use strict';
// Календар: день, тиждень, лінія поточного часу.
let calView='day';
// A dismissed master keeps a column after dismissal only while a booking there must be moved.
const present=(m,d)=>!m.left||d<=m.left||S.bookings.some(a=>a.staffId===m.id&&a.date===d&&C.occupies(a));
const monday=d=>C.add(d,-C.day(d));
const step=()=>page()==='calendar'&&['day','agenda'].includes(calView)?1:7;
// Stretch the day to the window height; the CSS minimum keeps short windows readable.
function fitCalendar(){
 const g=$('.calendar-grid,.week-grid');if(!g||!g.offsetParent)return;
 const box=g.parentElement,phone=innerWidth<=640,day=g.classList.contains('calendar-grid');
 let spare;
 // Phone: the grid scrolls inside a box that fills the screen above the bottom menu, so the master names stay pinned.
 if(phone){const top=box.getBoundingClientRect().top+scrollY,h=Math.max(300,innerHeight-top-76);box.style.height=h+'px';spare=h-g.querySelector('.cal-head').offsetHeight-2}
 else{box.style.height='';spare=innerHeight-(g.querySelector('.hour-track').getBoundingClientRect().top+scrollY)-parseFloat(getComputedStyle(app).paddingBottom)-2}
 // Phone day view: fixed 76px per hour so a 15-minute cell fits a fingertip.
 g.style.setProperty('--minute',(phone&&day?76/60:Math.max(1.05,spare/g.dataset.minutes))+'px');
}
// Red line at the current time: in the day view across every master, in the week view in today's column.
const nowMinutes=()=>{const t=new Date();return t.getHours()*60+t.getMinutes()};
function nowLine(reveal=false){
 document.querySelectorAll('.now-line').forEach(e=>e.remove());
 const g=$('.calendar-grid,.week-grid');if(!g||!g.dataset.from)return;
 const m=nowMinutes(),from=+g.dataset.from;
 // Outside the salon hours the line sticks to the edge; the label keeps the real time.
 const at=Math.min(Math.max(m,from),from+ +g.dataset.minutes),edge=m<at?' edge-start':m>at?' edge-end':'';
 const mark=label=>{const e=document.createElement('div');e.className='now-line'+edge;e.style.top='calc('+(at-from)+'*var(--minute))';if(label)e.innerHTML='<span>'+C.time(m)+'</span>';return e};
 let tracks;
 if(g.classList.contains('calendar-grid')){if(picked!==today())return;tracks=[...g.querySelectorAll('.staff-track')]}
 else{const k=Array.from({length:7},(_,j)=>C.add(monday(picked),j)).indexOf(today());if(k<0)return;tracks=[g.querySelectorAll('.day-track')[k]];if(reveal){const box=g.parentElement;box.scrollLeft=tracks[0].offsetLeft-(box.clientWidth-tracks[0].offsetWidth)/2}}
 tracks.forEach(x=>x.append(mark()));g.querySelector('.hour-track').append(mark(true));
}
// Агенда: записи дня за часом; швидкі дії лише для записів, які користувач може змінювати.
const mineBook=a=>can('bookEdit')&&ownCard(a.staffId);
function agendaRow(a){
 const c=find(S.clients,a.clientId),tel=can('clientView')&&c?.phone,q=mineBook(a)?QUICK.filter(([k])=>k==='confirmed'?a.status==='booked':C.active(a)).map(([k,l])=>b(l,'set-status',a.id+'|'+k,'tiny'+(k==='confirmed'?' primary':''))).join(''):'';
 return '<div class="entry"><div class="entry-data"><strong>'+C.time(a.start)+'–'+C.time(a.start+a.duration)+' · '+esc(c?.name||'—')+'</strong> '+status(a)+(tel?' <a href="tel:'+esc(c.phone.replace(/[^\d+]/g,''))+'">'+esc(C.telShow(c.phone))+'</a>':'')+'<p class="sub">'+esc(a.serviceName)+' · '+esc(nameOf(S.staff,a.staffId))+'</p></div><div class="actions">'+q+b('Відкрити','edit-book',a.id,'tiny')+'</div></div>';
}
function agenda(all){
 const n=all.filter(a=>a.status==='booked'&&mineBook(a)).length,t=today(),tm=C.add(t,1);
 return panel('<div class="toolbar"><div class="seg" role="group" aria-label="День агенди">'+[[t,'Сьогодні'],[tm,'Завтра']].map(([d,l])=>'<button type="button" class="seg-btn" data-act="agenda-day" data-id="'+d+'" aria-pressed="'+(picked===d)+'">'+l+'</button>').join('')+'</div>'+(n?b('Підтвердити всі ('+n+')','confirm-day','','primary'):'')+'</div><h2>'+esc(dateLabel(picked))+'</h2>'+(all.map(agendaRow).join('')||empty('На цей день записів немає.')),'agenda');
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
 const span=calView==='week'?Array.from({length:7},(_,k)=>C.add(monday(picked),k)):[picked],team=masters().filter(m=>!m.hidden&&span.some(d=>present(m,d)));
 if(filter!=='all'&&!find(team,filter))filter='all';
 const staff=team.filter(x=>filter==='all'||x.id===filter);
 const h=C.venue(S,picked), all=S.bookings.filter(a=>a.date===picked&&staff.some(x=>x.id===a.staffId)).sort((a,b)=>a.start-b.start);
 const count=S.bookings.filter(x=>span.includes(x.date)&&staff.some(m=>m.id===x.staffId)&&C.occupies(x)).length;
 const canBook=!can('bookEdit')||S.services.length;
 return head('Календар','Записи клієнтів і завантаженість команди на день.',ready&&can('bookEdit')?b('+ Новий запис','new-book','',intro?'':'primary'):'')+moveBar()+conflictBanner()+intro+
 '<div class="toolbar"><div class="controls">'+b('‹','prev','','icon-btn')+input('picked','date',picked,'aria-label="Дата календаря"')+b('›','next','','icon-btn')+b('Сьогодні','today')+(['day','agenda'].includes(calView)?'':'<span class="range-label">'+weekLabel()+'</span>')+'</div><div class="controls">'+viewSwitch()+(calView==='team'?'':select('staffFilter',opt('all','Усі майстри',filter)+team.map(x=>opt(x.id,x.name,filter)).join('')))+'</div></div>'+
 (calView==='team'?'':calView==='agenda'?'<div class="cal-info">'+freeChip()+'<span>Записів: <strong>'+count+'</strong></span>'+callChip()+'</div>':'<div class="cal-info">'+freeChip()+'<strong>'+esc(calView==='week'?(hoursSummary()||'зачинено'):times(h))+'</strong><span>Записів: <strong>'+count+'</strong></span>'+callChip()+nextChip()+(S.demo?'<span class="mode-label">Демо-дані</span>':'')+
 '<div class="legend"><span><b></b>Вільно</span><span><b class="sw-closed"></b>Поза зміною / зачинено</span><span><b class="sw-break"></b>Перерва</span><span><i class="mark">○</i>Заплановано</span><span><i class="mark">●</i>Підтверджено</span><span><em class="done-tag">Завершено</em></span><span><b class="sw-open"></b>Минулий, не закритий</span></div></div>')+
 (calView==='agenda'?agenda(all):calView==='week'?weekGrid(staff):calView==='team'?panel('<h2>Графік команди</h2>'+teamSchedule()):grid(staff,h,all))+
 (calView==='day'&&all.some(a=>!C.occupies(a))?'<div class="cal-desktop" style="margin-top:12px">'+panel('<h2>Скасовані та неявки</h2>'+all.filter(a=>!C.occupies(a)).map(bookingEntry).join(''))+'</div>':'')+
 (!canBook&&!intro?'<p class="notice" style="margin-top:12px">Власник ще не додав послуг, тому записувати поки не можна.</p>':'')+
 (ready&&can('bookEdit')?b('+','new-book','','primary fab').replace('<button','<button aria-label="Новий запис"'):'');
}
// Записи зі статусом «Заплановано» від сьогодні: клієнт ще не підтвердив візит.
const toCall=()=>S.bookings.filter(a=>a.status==='booked'&&a.date>=today()).sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start);
const freeChip=()=>can('bookEdit')&&S.services.length?'<button type="button" class="chip-btn" data-act="free-window">Вільне вікно</button>':'';
const callChip=()=>{const n=toCall().length;return n?'<button type="button" class="chip-btn" data-act="call-list">Треба подзвонити: <strong>'+n+'</strong></button>':''};
function nextChip(){
 const t=today(),m=nowMinutes(),a=S.bookings.filter(x=>C.occupies(x)&&(x.date>t||x.date===t&&x.start>=m)).sort((x,y)=>x.date.localeCompare(y.date)||x.start-y.start)[0];
 return a?'<button type="button" class="chip-btn" data-act="edit-book" data-id="'+esc(a.id)+'">Наступний: <strong>'+(a.date===t?'':dateLabel(a.date)+' ')+C.time(a.start)+'</strong> · '+esc(nameOf(S.clients,a.clientId))+'</button>':'';
}
function callList(){
 const list=toCall(),edit=can('bookEdit');
 openDialog('Треба подзвонити','<div class="call-list">'+(list.map(a=>{const c=find(S.clients,a.clientId);return '<div class="entry"><div class="entry-data"><strong>'+esc(c?.name||'—')+'</strong>'+(can('clientView')&&c?.phone?' <a href="tel:'+esc(c.phone.replace(/[^\d+]/g,''))+'">'+esc(C.telShow(c.phone))+'</a>':'')+'<p class="sub">'+esc(a.serviceName)+' · '+esc(nameOf(S.staff,a.staffId))+'<br>'+esc(dateLabel(a.date))+' · '+C.time(a.start)+'</p></div>'+(edit&&ownCard(a.staffId)?b('Підтверджено','confirm-book',a.id,'tiny primary'):'')+'</div>'}).join('')||empty('Усі візити підтверджено.'))+'</div>');
}
// Every unavailable stretch says why; a tap shows the same text.
function laneBands(m,d,from,to,pos){
 const h=C.venue(S,d),w=C.staffShift(S,m.id,d);let out='';
 const band=(x,y,text,cls='')=>{if(y>x)out+='<div class="cal-band'+cls+'" data-why="'+esc(text)+'" title="'+esc(text)+'" style="'+pos(x,y)+'"><span>'+esc(text)+'</span></div>'};
 if(!h){band(from,to,'Салон зачинено');return out}
 band(from,h.from,'Салон зачинено');band(h.to,to,'Салон зачинено');
 const start=w?Math.max(h.from,w.from):h.to,end=w?Math.min(h.to,w.to):h.to;
 if(start>=end){band(h.from,h.to,w?'Поза зміною':'Не працює');return out}
 band(h.from,start,'Поза зміною');band(end,h.to,'Поза зміною');
 if(w.pause)band(Math.max(start,w.pause.from),Math.min(end,w.pause.to),'Перерва '+C.time(w.pause.from)+'–'+C.time(w.pause.to),' pause');
 return out;
}
const weekLabel=()=>dayShort(monday(picked))+' – '+dayShort(C.add(monday(picked),6));
function viewSwitch(){return '<div class="seg" role="group" aria-label="Вигляд календаря">'+[['day','День'],['week','Тиждень'],['agenda','Агенда'],['team','Графік']].map(([k,l])=>'<button type="button" class="seg-btn" data-act="view" data-id="'+k+'" aria-pressed="'+(calView===k)+'">'+l+'</button>').join('')+'</div>'}
Object.assign(actions,{
 'prev':()=>{picked=C.add(picked,-step());render()},
 'next':()=>{picked=C.add(picked,step());render()},
 'call-list':callList,
 'confirm-book':async v=>{const n=clone(S);find(n.bookings,v).status='confirmed';if(window.SalonServer)await saveServer(n);else save(n);render();callList()},
 'agenda-day':v=>{picked=v;render()},
 'confirm-day':async()=>{
  const n=clone(S),ids=S.bookings.filter(a=>a.date===picked&&a.status==='booked'&&mineBook(a)&&(filter==='all'||a.staffId===filter)).map(a=>a.id);
  if(!ids.length||!confirm('Підтвердити записів: '+ids.length+' ('+dateLabel(picked)+')?'))return;
  ids.forEach(i=>find(n.bookings,i).status='confirmed');
  try{if(window.SalonServer)await saveServer(n);else save(n);render();notify('Підтверджено: '+ids.length+'.')}catch(e){notify(e.message)}
 },
 'view':v=>{calView=v;render()},
 'open-day':v=>{picked=v;calView='day';render()},
 'today':()=>{picked=today();render()},
 'first-book':v=>{let m;for(let i=0;i<14&&!m;i++){const d=C.add(today(),i);m=masters().find(x=>!x.left&&!x.hidden&&S.services.some(v=>v.staffIds.includes(x.id)&&C.free(S,x.id,d,v.duration).length));if(m)picked=d}render();bookingDialog(null,m?.id||'')}
});
document.addEventListener('click',e=>{const x=e.target.closest('.cal-band[data-why]');if(x)notify(x.dataset.why)});
document.addEventListener('change',e=>{
 const n=e.target.name,v=e.target.value;
 if(n==='picked'&&C.dateOK(v)){picked=v;render()}
 if(n==='staffFilter'){filter=v;render()}
});

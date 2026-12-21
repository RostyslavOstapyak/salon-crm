'use strict';
const C=Core,$=x=>document.querySelector(x), app=$('#app'),dlg=$('#dialog'),db=$('#dialog-body'), KEY='salon-crm-local-v1';
const esc=x=>String(x??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const find=(l,i)=>l.find(x=>x.id===i), clone=x=>JSON.parse(JSON.stringify(x)), today=()=>C.dateKey(), opt=(v,label,i)=>'<option value="'+esc(v)+'"'+(v===i?' selected':'')+'>'+esc(label)+'</option>';
const b=(label,act,val='',classes='')=>'<button type="button" class="btn '+classes+'" data-act="'+act+'" data-id="'+esc(val)+'">'+esc(label)+'</button>';
const fmt=n=>n===0?'0 грн':new Intl.NumberFormat('uk-UA',{maximumFractionDigits:2}).format(n)+' грн';
const dateLabel=d=>new Intl.DateTimeFormat('uk-UA',{weekday:'long',day:'numeric',month:'long'}).format(C.parseDate(d));
const times=r=>r?C.time(r.from)+' – '+C.time(r.to):'Зачинено';
const nameOf=(l,id)=>find(l,id)?.name||'—';
const field=(label,html,full=false)=>'<label class="field'+(full?' full':'')+'">'+label+html+'</label>';
const input=(name,type,value,extra='')=>'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+extra+'>';
const select=(name,values)=>'<select name="'+name+'">'+values+'</select>';
const status=a=>'<span class="badge '+esc(a.status)+'">'+esc(C.statuses[a.status])+'</span>';
const panel=(body,extra='')=>'<section class="panel '+extra+'">'+body+'</section>';
let S, warning='', picked=today(), filter='all', scheduler='', special=picked, search='', tm;
if(window.SalonServer)S=window.SalonServer.initial.data;else try{const raw=localStorage.getItem(KEY);S=raw?JSON.parse(raw):C.sample();if(!C.valid(S))throw Error();if(!raw)localStorage.setItem(KEY,JSON.stringify(S))}catch{warning='Локальні дані не вдалося прочитати або зберегти. Перевірте налаштування браузера. Якщо маєте резервну копію, її можна відновити в «Налаштуваннях».';S=C.sample()}
function save(next){if(!C.valid(next))throw Error('Дані мають помилки. Зміни не записано.');try{localStorage.setItem(KEY,JSON.stringify(next))}catch{throw Error('Браузер не зберіг зміни. Перевірте дозволи та вільне місце.')}S=next;warning=''}
async function saveServer(next){if(!C.valid(next))throw Error('Некоректні дані.');await window.SalonServer.save(next);S=next;warning=''}
function notify(msg){const t=$('#toast');t.textContent=msg;clearTimeout(tm);tm=setTimeout(()=>t.textContent='',4600)}
function err(form,msg){form.querySelector('.error').textContent=msg}
function head(title,desc,action=''){return '<header class="page-head"><div><p class="eyebrow">Робочий простір <span aria-hidden="true">/</span> CRM</p><h1>'+title+'</h1><p class="sub">'+desc+'</p></div>'+action+'</header>'}
function empty(text){return '<p class="page-note">'+text+'</p>'}
let calView='day';
const monday=d=>C.add(d,-C.day(d));
const step=()=>page()==='calendar'&&calView==='day'?1:7;
const masters=()=>S.staff.filter(C.bookable);
const dayShort=d=>new Intl.DateTimeFormat('uk-UA',{weekday:'short',day:'numeric',month:'short'}).format(C.parseDate(d));
const isOwner=()=>!window.SalonServer||window.SalonServer.user.role==='owner';
const moved={schedule:'staff',data:'settings'}; // addresses from before the sections were regrouped
function page(){const h=location.hash.slice(1),v=moved[h]||h;return (isOwner()?['calendar','clients','staff','services','economy','settings']:['calendar','clients']).includes(v)?v:'calendar'}
// Stretch the day to the window height; the CSS minimum keeps short windows readable.
function fitCalendar(){
 const g=$('.calendar-grid,.week-grid');if(!g||!g.offsetParent)return;
 const top=g.querySelector('.hour-track').getBoundingClientRect().top+scrollY,spare=innerHeight-top-parseFloat(getComputedStyle(app).paddingBottom)-2;
 g.style.setProperty('--minute',Math.max(.9,spare/g.dataset.minutes)+'px');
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
function render(){
 const p=page();app.dataset.page=p;document.querySelectorAll('[data-nav]').forEach(a=>a.dataset.nav===p?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 app.innerHTML=(warning?'<div class="notice" role="alert">'+esc(warning)+'</div>':'')+({calendar,clients,staff:staffPage,services,economy,settings}[p]());
 fitCalendar();nowLine(true);
 if(p==='settings'&&window.SalonServer)window.SalonServer.mountTeam();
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
 if(!masters().length)return head('Календар',intro?'Кілька кроків, і можна приймати записи.':'Записи клієнтів і завантаженість команди на день.')+(intro||panel(empty('Власник ще не додав майстрів.')));
 if(filter!=='all'&&!find(masters(),filter))filter='all';
 const staff=masters().filter(x=>filter==='all'||x.id===filter);
 const h=C.venue(S,picked), all=S.bookings.filter(a=>a.date===picked&&staff.some(x=>x.id===a.staffId)).sort((a,b)=>a.start-b.start);
 const span=calView==='week'?Array.from({length:7},(_,k)=>C.add(monday(picked),k)):[picked],total=staff.reduce((v,m)=>span.reduce((u,d)=>{const z=C.loadFor(S,m.id,d);return {cap:u.cap+z.cap,used:u.used+z.used}},v),{cap:0,used:0}),count=S.bookings.filter(x=>span.includes(x.date)&&staff.some(m=>m.id===x.staffId)&&C.occupies(x)).length;
 const canBook=staff.length&&S.services.length;
 return head('Календар','Записи клієнтів і завантаженість команди на день.',ready?b('+ Новий запис','new-book','','primary'):'')+conflictBanner()+intro+
 '<div class="toolbar"><div class="controls">'+b('‹','prev','','icon-btn')+input('picked','date',picked,'aria-label="Дата календаря"')+b('›','next','','icon-btn')+b('Сьогодні','today')+(calView==='day'?'':'<span class="range-label">'+weekLabel()+'</span>')+'</div><div class="controls">'+viewSwitch()+(calView==='team'?'':select('staffFilter',opt('all','Усі майстри',filter)+masters().map(x=>opt(x.id,x.name,filter)).join('')))+(S.demo?'<span class="mode-label">Демо-дані</span>':'')+'</div></div>'+
 (calView==='team'?'':'<div class="columns"><div class="kpi"><strong>'+esc(calView==='week'?(hoursSummary()||'зачинено'):times(h))+'</strong><p class="sub">Години салону</p></div><div class="kpi"><strong>'+count+'</strong><p class="sub">'+(calView==='week'?'Записи тижня':'Записи дня')+'</p></div><div class="kpi"><strong>'+(total.cap?Math.round(100*total.used/total.cap)+'%':'—')+'</strong><p class="sub">'+total.used+' із '+total.cap+' доступних хв</p></div></div>'+
 '<div class="legend"><span><b></b>Вільно</span><span><b class="sw-closed"></b>Поза зміною / зачинено</span><span><b class="sw-break"></b>Перерва</span><span><b class="sw-booked"></b>Запис</span></div>')+
 (calView==='week'?weekGrid(staff):calView==='team'?panel('<h2>Графік команди</h2>'+teamSchedule()):grid(staff,h,all))+
 (calView==='day'&&all.some(a=>!C.occupies(a))?'<div class="cal-desktop" style="margin-top:12px">'+panel('<h2>Скасовані та неявки</h2>'+all.filter(a=>!C.occupies(a)).map(bookingEntry).join(''))+'</div>':'')+
 (!canBook&&!intro?'<p class="notice" style="margin-top:12px">Власник ще не додав послуг, тому записувати поки не можна.</p>':'')+
 (ready?b('+','new-book','','primary fab').replace('<button','<button aria-label="Новий запис"'):'');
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
function viewSwitch(){return '<div class="seg" role="group" aria-label="Вигляд календаря">'+[['day','День'],['week','Тиждень'],['team','Графік команди']].map(([k,l])=>'<button type="button" class="seg-btn" data-act="view" data-id="'+k+'" aria-pressed="'+(calView===k)+'">'+l+'</button>').join('')+'</div>'}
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
  tracks+='<div class="day-track">'+staff.map(m=>'<div class="lane">'+laneBands(m,d,from,to,pos)+visible.filter(a=>a.date===d&&a.staffId===m.id).map(a=>'<button type="button" class="appt week-appt '+esc(a.status)+(bad.has(a.id)?' clash':'')+'" data-act="edit-book" data-id="'+esc(a.id)+'" title="'+esc(m.name+' · '+C.time(a.start)+' · '+nameOf(S.clients,a.clientId)+' · '+a.serviceName)+'" style="'+pos(a.start,a.start+a.duration)+'border-left-color:'+m.color+'"><strong>'+C.time(a.start)+'</strong><small>'+esc(nameOf(S.clients,a.clientId))+'</small></button>').join('')+'</div>').join('')+'</div>';
 }
 return '<div class="week-legend">'+staff.map(m=>'<span><b style="background:'+m.color+'"></b>'+esc(m.name)+'</span>').join('')+'<span class="muted">Натисніть на день, щоб відкрити його докладно.</span></div><div class="calendar-scroll cal-desktop"><div class="week-grid" style="--min:'+Math.max(700,staff.length*7*52+62)+'px;--h:'+size(to-from)+'" data-minutes="'+(to-from)+'" data-from="'+from+'"><div class="cal-head">Час</div>'+heads+'<div class="hour-track">'+labels+'</div>'+tracks+'</div></div>';
}
function teamSchedule(){
 const days=Array.from({length:7},(_,i)=>C.add(monday(picked),i)),clash=C.impacted(S),own=isOwner(),now=today();
 const head=days.map(d=>'<th scope="col"'+(d===now?' class="today"':'')+'><span>'+C.DAYS[C.day(d)]+'</span><small>'+d.slice(8)+'.'+d.slice(5,7)+'</small></th>').join('');
 const salon='<tr class="salon-row"><th scope="row">Години салону</th>'+days.map(d=>{const h=C.venue(S,d);return '<td>'+(h?C.time(h.from)+'–'+C.time(h.to):'<span class="muted">зачинено</span>')+'</td>'}).join('')+'<td></td></tr>';
 const rows=S.staff.map(x=>{
  let total=0;
  const cells=days.map(d=>{
   const w=C.staffShift(S,x.id,d),exc=Object.hasOwn(x.overrides,d),n=S.bookings.filter(a=>a.staffId===x.id&&a.date===d&&C.occupies(a)).length,bad=clash.filter(a=>a.staffId===x.id&&a.date===d).length;
   if(w)total+=C.shiftMinutes(w);
   const inner=(w?'<strong>'+C.time(w.from)+'–'+C.time(w.to)+'</strong>'+(w.pause?'<small>перерва '+C.time(w.pause.from)+'–'+C.time(w.pause.to)+'</small>':''):'<span class="off-label">Вихідний</span>')+(exc?'<small class="tag">виняток</small>':'')+(C.bookable(x)&&n?'<small>'+n+' '+(n===1?'запис':'записів')+'</small>':'')+(bad?'<small class="tag bad">конфлікт: '+bad+'</small>':'');
   return '<td class="'+(w?'on':'off')+(exc?' exc':'')+(bad?' clash':'')+(d===now?' today':'')+'">'+(own?'<button type="button" class="day-cell" data-act="edit-day" data-id="'+esc(x.id+'|'+d)+'" aria-label="'+esc(x.name+', '+dayShort(d)+': змінити зміну')+'">'+inner+'</button>':inner)+'</td>';
  }).join('');
  return '<tr><th scope="row"><span class="dot" style="background:'+x.color+'"></span><span class="who"><b>'+esc(x.name)+'</b><small>'+esc(C.roles[x.role||'master'])+'</small></span></th>'+cells+'<td class="num"><b>'+hoursText(total)+'</b></td></tr>';
 }).join('');
 return '<div class="scroller"><table class="team-week"><thead><tr><th scope="col">Співробітник</th>'+head+'<th scope="col" class="num">За тиждень</th></tr></thead><tbody>'+salon+rows+'</tbody></table></div><p class="sub">'+(own?'Натисніть на клітинку, щоб змінити зміну цього дня. ':'')+'«Виняток» означає разову зміну графіка на цю дату. Години салону обмежують запис, але не графік адміністраторів і прибиральників.</p>';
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
  heads+='<div class="cal-head"><span class="dot" style="background:'+m.color+'"></span> '+esc(m.name)+'<span class="sub">'+(z.percent===null?'Не працює':z.percent+'% · '+z.used+'/'+z.cap+' хв')+'</span></div>';
  let cells='';
  const bands=laneBands(m,picked,from,to,pos);
  for(const v of seg)for(let n=Math.ceil(v.from/15)*15;n<v.to;n+=15){if(!C.slotProblem(S,{date:picked,staffId:m.id,start:n,duration:Math.min(15,v.to-n)}))cells+='<button type="button" class="cell" data-act="slot" data-id="'+esc(m.id+'|'+n)+'" aria-label="'+esc(m.name+' '+C.time(n))+'" style="'+pos(n,Math.min(n+15,v.to))+'">+ '+C.time(n)+'</button>'}
  const bookings=visible.filter(a=>a.staffId===m.id).map(a=>'<button type="button" class="appt '+esc(a.status)+(bad.has(a.id)?' clash':'')+'" data-act="edit-book" data-id="'+esc(a.id)+'" title="'+esc(C.time(a.start)+' · '+nameOf(S.clients,a.clientId)+' · '+a.serviceName)+'" style="'+pos(a.start,a.start+a.duration)+'"><strong>'+C.time(a.start)+' · '+esc(nameOf(S.clients,a.clientId))+'</strong><small>'+esc(a.serviceName)+'</small></button>').join('');
  tracks+='<div class="staff-track">'+bands+cells+bookings+'</div>';
 }
 return '<div class="calendar-scroll cal-desktop"><div class="calendar-grid" style="--cols:'+staff.length+';--min:'+Math.max(280,staff.length*145+62)+'px;--h:'+size(to-from)+'" data-minutes="'+(to-from)+'" data-from="'+from+'"><div class="cal-head">Час</div>'+heads+'<div class="hour-track">'+labels+'</div>'+tracks+'</div></div>';
}
function rangeEditor(i,label,r,pauses){
 const time=(caption,name,value)=>'<label class="time"><span>'+caption+'</span>'+input(name+i,'time',value)+'</label>';
 return '<div class="edit-row'+(pauses?'':' simple')+'"><strong class="day">'+label+'</strong><label class="works"><input type="checkbox" name="on'+i+'" '+(r?'checked':'')+'> Працює</label>'+time('Початок','from',C.time(r?.from??540))+time('Кінець','to',C.time(r?.to??1080))+(pauses?time('Перерва з','pauseFrom',r?.pause?C.time(r.pause.from):'')+time('Перерва до','pauseTo',r?.pause?C.time(r.pause.to):''):'')+'</div>';
}
function saveButton(){return '<div class="error" role="alert"></div><div class="form-actions"><button class="btn primary">Зберегти</button></div>'}
function staffPage(){
 const m=find(S.staff,scheduler)||S.staff[0],open=C.venue(S,today());
 scheduler=m?.id||'';
 const top=head('Команда','Графік роботи кожного співробітника: майстрів, адміністраторів, прибиральників.',b('+ Співробітник','new-staff','','primary'));
 if(!m)return top+panel(empty('Ще немає співробітників. Додайте першого, і тут з’явиться його графік.'));
 const clash=C.impacted(S).length?panel('<h2>Конфлікти графіка</h2>'+conflictList(),'conflicts'):'';
 const list=panel(S.staff.map(x=>{const w=C.staffShift(S,x.id,today());return '<button type="button" class="staff-item" data-act="pick-staff" data-id="'+esc(x.id)+'"'+(x===m?' aria-current="true"':'')+'><strong><span class="dot" style="background:'+x.color+'"></span> '+esc(x.name)+'</strong><span class="sub">'+esc(C.roles[x.role||'master'])+' · '+(C.bookable(x)&&!open?'салон сьогодні зачинено':w?'сьогодні '+times(w):'сьогодні вихідний')+'</span></button>'}).join(''),'staff-list');
 const week=panel('<h2>Тижневий графік</h2><p class="sub">'+(C.bookable(m)?'Запис можливий лише в межах годин салону: '+esc(hoursSummary()||'зараз зачинено')+'.':'Робочі години цього співробітника.')+'</p><form data-form="shifts" data-id="'+esc(m.id)+'"><div class="scroller"><div class="schedule-inner">'+C.DAYS.map((d,i)=>rangeEditor(i,d,m.week[i],true)).join('')+'</div></div>'+saveButton()+'</form>');
 const override=panel('<h2>Виняток на одну дату</h2><p class="sub">Для разової зміни, відпустки або вихідного. Тижневий графік не змінюється. Якщо на цю дату вже є записи, система покаже конфлікт.</p><div class="controls">'+input('special','date',special,'aria-label="Дата винятку"')+'<span class="badge">'+(Object.hasOwn(m.overrides,special)?'Є виняток':'Тижневий графік')+'</span></div><form data-form="override" data-id="'+esc(m.id)+'"><div class="scroller"><div class="schedule-inner">'+rangeEditor(0,'Дата',C.staffShift(S,m.id,special),true)+'</div></div><div class="error" role="alert"></div><div class="form-actions">'+(Object.hasOwn(m.overrides,special)?b('Прибрати виняток','clear-special',m.id):'')+'<button class="btn primary">Зберегти виняток</button></div></form>');
 const skills=C.bookable(m)?panel('<h2>Послуги майстра</h2>'+(S.services.length?'<p class="sub">Позначте, що виконує майстер.</p><form data-form="staff-services" data-id="'+esc(m.id)+'"><div class="checklist">'+S.services.map(x=>'<label><input type="checkbox" name="eligible" value="'+esc(x.id)+'" '+(x.staffIds.includes(m.id)?'checked':'')+'> '+esc(x.name)+'</label>').join('')+'</div>'+saveButton()+'</form>':'<p class="sub">Послуг ще немає.</p><div class="actions"><a class="btn" href="#services">Перейти до послуг</a></div>')):'';
 const nav='<div class="controls">'+b('‹','prev','','icon-btn')+b('›','next','','icon-btn')+b('Цей тиждень','today')+'<span class="range-label">'+weekLabel()+'</span></div>';
 return top+clash+panel('<div class="line team-line"><h2>Графік команди</h2>'+nav+'</div>'+teamSchedule(),'team-panel')+'<div class="staff-layout">'+list+'<div class="stack"><div class="line staff-title"><h2><span class="dot" style="background:'+m.color+'"></span> '+esc(m.name)+' <span class="badge">'+esc(C.roles[m.role||'master'])+'</span></h2>'+b('Редагувати','edit-staff',m.id,'tiny')+'</div><div class="stack cards">'+week+override+skills+'</div></div></div>';
}
function clients(){return head('Клієнти','Контакти та історія візитів.',b('+ Клієнт','new-client','','primary'))+panel('<div class="find">'+input('search','search',search,'placeholder="Ім’я або телефон" aria-label="Пошук клієнтів"')+'</div><div id="client-list">'+clientList()+'</div>')}
function clientList(){const q=search.trim().toLowerCase(),p=C.phone(search);return S.clients.filter(x=>!q||x.name.toLowerCase().includes(q)||(p&&C.phone(x.phone).includes(p))).slice().sort((a,b)=>a.name.localeCompare(b.name,'uk')).map(x=>'<div class="entry"><div class="entry-data"><strong>'+esc(x.name)+'</strong><p class="sub">'+esc(x.phone)+' · Візитів: '+S.bookings.filter(a=>a.clientId===x.id).length+'</p></div>'+b('Картка','client-card',x.id,'tiny')+'</div>').join('')||empty('Клієнтів не знайдено.')}
function services(){
 const cell=(label,html)=>'<td data-label="'+label+'">'+html+'</td>';
 const rows=S.services.map(v=>'<tr><th scope="row">'+esc(v.name)+'</th>'+cell('Тривалість',v.duration+' хв')+cell('Ціна',fmt(v.price))+cell('Хто виконує','<span class="people">'+(v.staffIds.map(i=>find(S.staff,i)).filter(Boolean).map(m=>'<span class="person"><span class="dot" style="background:'+m.color+'"></span>'+esc(m.name)+'</span>').join('')||'<span class="muted">Немає призначених майстрів</span>')+'</span>')+'<td class="row-action">'+b('Редагувати','edit-service',v.id)+'</td></tr>').join('');
 return head('Послуги','Тривалість, ціна та майстри, які виконують послугу.',b('+ Послуга','new-service','','primary'))+panel(rows?'<table class="table"><thead><tr><th scope="col">Назва</th><th scope="col">Тривалість</th><th scope="col">Ціна</th><th scope="col">Хто виконує</th><th scope="col"><span class="visually-hidden">Дії</span></th></tr></thead><tbody>'+rows+'</tbody></table>':empty('Послуг ще немає. Додайте першу.'));
}
let ecoTab='pay',ecoMonth=C.monthShift(today().slice(0,7),-1),ecoOpen=new Set();
const monthName=m=>{const t=new Intl.DateTimeFormat('uk-UA',{month:'long',year:'numeric'}).format(C.parseDate(m+'-15'));return t.charAt(0).toUpperCase()+t.slice(1)};
const hoursText=n=>{const h=Math.floor(n/60),m=n%60;return h+' год'+(m?' '+m+' хв':'')};
const signed=n=>(n<0?'−':n>0?'+':'')+fmt(Math.abs(n));
function economy(){
 const E=C.econ(S,ecoMonth,today()),cur=ecoMonth===today().slice(0,7);
 const th=(t,c='')=>'<th scope="col"'+(c?' class="'+c+'"':'')+'>'+t+'</th>';
 const switcher='<div class="month-nav"><button type="button" class="btn" data-act="eco-prev" aria-label="Попередній місяць">‹</button><strong aria-live="polite">'+esc(monthName(ecoMonth))+'</strong><button type="button" class="btn" data-act="eco-next" aria-label="Наступний місяць">›</button>'+(ecoMonth===C.monthShift(today().slice(0,7),-1)?'':b('Минулий місяць','eco-last','','tiny'))+'</div>';
 const kpi=(label,value,note,tone='')=>'<div class="eco-kpi '+tone+'"><span>'+label+'</span><strong>'+value+'</strong><small>'+note+'</small></div>';
 const kpis='<div class="eco-kpis">'+kpi('Виручка',fmt(E.revenue),E.count+' завершених послуг')+kpi('Зарплати',fmt(E.salaries),'ставка + відсоток')+kpi('Витрати',fmt(E.spent),E.expenses.length+' записів')+kpi('Прибуток',signed(E.profit),'виручка − зарплати − витрати',E.profit<0?'neg':'pos')+'</div>';
 const pending=E.pending?'<div class="notice" role="status">Є '+E.pending+' записів минулих днів без статусу «Завершено». У виручку й зарплати вони не входять. <a href="#calendar">Відкрити календар</a></div>':'';
 const rows=E.staff.map(x=>{
  const open=ecoOpen.has(x.id),mst=x.role==='master',na='<span class="muted">—</span>',none='<span class="muted">немає</span>';
  const main='<tr class="eco-row'+(open?' open':'')+'" data-act="eco-open" data-id="'+esc(x.id)+'"><th scope="row"><button type="button" class="eco-toggle" data-act="eco-open" data-id="'+esc(x.id)+'" aria-expanded="'+open+'"><span class="chev" aria-hidden="true">▸</span><span class="dot" style="background:'+x.color+'"></span><span class="who"><b>'+esc(x.name)+'</b><small>'+esc(C.roles[x.role])+'</small></span></button></th><td class="num">'+hoursText(x.minutes)+'<small>норма '+hoursText(x.norm)+'</small></td><td class="num">'+(x.rate?fmt(x.rate)+'<small>за годину</small>':none)+'</td><td class="num">'+(mst?(x.percent?x.percent+'%':none):na)+'</td><td class="num">'+(mst?x.count:na)+'</td><td class="num">'+(mst?fmt(x.revenue):na)+'</td><td class="num pay">'+fmt(x.pay)+'</td></tr>';
  if(!open)return main;
  const stat=(l,v,n='')=>'<div class="eco-stat"><span>'+l+'</span><strong>'+v+'</strong>'+(n?'<small>'+n+'</small>':'')+'</div>';
  const diff=x.minutes-x.norm,stats='<div class="eco-stats">'+(mst?stat('Зайнято клієнтами',hoursText(x.busy),'з '+hoursText(x.minutes)+' за графіком')+stat('Завантаження',x.load===null?'—':x.load+'%','частка робочого часу')+stat('Середній чек',x.count?fmt(x.avg):'—',x.count+' послуг')+stat('Виручка за годину',x.minutes?fmt(x.perHour):'—'):stat('Відпрацьовано',hoursText(x.minutes),'за графіком')+stat('Норма місяця',hoursText(x.norm),'стандартна зміна')+stat('Різниця з нормою',diff?(diff<0?'−':'+')+hoursText(Math.abs(diff)):'0 год',diff?(diff<0?'менше за норму':'більше за норму'):'норма виконана'))+'</div>';
  const lines='<div class="eco-sum"><h3>З чого складається виплата</h3><div class="eco-line"><span>За години</span><span>'+(x.rate?hoursText(x.minutes)+' × '+fmt(x.rate)+'/год':'ставки немає')+'</span><strong>'+fmt(x.base)+'</strong></div>'+(mst?'<div class="eco-line"><span>За послуги</span><span>'+(x.percent?x.percent+'% від '+fmt(x.revenue):'відсотка немає')+'</span><strong>'+fmt(x.share)+'</strong></div>':'')+'<div class="eco-line total"><span>До виплати</span><span></span><strong>'+fmt(x.pay)+'</strong></div></div>';
  const det=!mst?'':'<div><h3>Послуги майстра</h3>'+(x.services.length?'<table class="eco-sub"><thead><tr>'+th('Послуга')+th('Виконано','num')+th('Сума послуг','num')+th(x.percent?'Майстру ('+x.percent+'%)':'Майстру','num')+'</tr></thead><tbody>'+x.services.map(r=>'<tr><th scope="row">'+esc(r.name)+'<span class="bar"><i style="width:'+Math.round(r.sum*100/x.revenue)+'%"></i></span></th><td class="num">'+r.count+'</td><td class="num">'+fmt(r.sum)+'</td><td class="num">'+(x.percent?fmt(r.share):'<span class="muted">—</span>')+'</td></tr>').join('')+'</tbody></table>':'<p class="sub">У цьому місяці немає завершених послуг.</p>')+'</div>';
  return main+'<tr class="eco-detail"><td colspan="7">'+stats+'<div class="eco-detail-body'+(mst?'':' single')+'">'+lines+det+'</div><div class="actions">'+b('Змінити ставку й відсоток','edit-staff',x.id,'tiny')+'</div></td></tr>';
 }).join('');
 const salary=panel('<h2>Зарплати команди</h2><p class="sub">Години беруться з графіка (без перерв'+(cur?', до сьогодні':'')+'). Норма — це стандартна зміна з налаштувань. Відсоток рахується від завершених послуг майстра. Натисніть на рядок, щоб побачити розрахунок.</p>'+(E.staff.length?'<div class="scroller"><table class="eco-table eco-pay"><thead><tr>'+th('Співробітник')+th('Відпрацьовано','num')+th('Ставка','num')+th('Відсоток','num')+th('Послуг','num')+th('Виручка','num')+th('До виплати','num')+'</tr></thead><tbody>'+rows+'</tbody><tfoot><tr><th scope="row">Разом</th><td colspan="4"></td><td class="num">'+fmt(E.revenue)+'</td><td class="num pay">'+fmt(E.salaries)+'</td></tr></tfoot></table></div>':empty('Ще немає співробітників.')));
 const top=E.services[0]?.count||1;
 const svc=panel('<div class="line"><h2>Які послуги продаються</h2>'+b('+ Послуга','new-service','','primary')+'</div>'+(E.services.length?'<div class="scroller"><table class="eco-table"><thead><tr>'+th('Послуга')+th('Виконано')+th('Виручка')+th('Частка виручки')+'</tr></thead><tbody>'+E.services.map((r,i)=>'<tr><th scope="row">'+esc(r.name)+(i===0?' <span class="badge">Найпопулярніша</span>':'')+'</th><td><span class="bar"><i style="width:'+Math.round(r.count*100/top)+'%"></i></span> '+r.count+'</td><td>'+fmt(r.sum)+'</td><td>'+(E.revenue?Math.round(r.sum*100/E.revenue):0)+'%</td></tr>').join('')+'</tbody></table></div>':empty('У цьому місяці ще немає завершених послуг.')));
 const exp=panel('<div class="line"><h2>Витрати</h2>'+b('+ Витрата','new-expense','','primary')+'</div>'+(E.expenses.length?'<div class="eco-chips">'+E.categories.map(c=>'<span class="eco-chip"><span>'+esc(c.name)+'</span><strong>'+fmt(c.sum)+'</strong><small>'+Math.round(c.sum*100/E.spent)+'%</small></span>').join('')+'</div><div class="scroller"><table class="eco-table"><thead><tr>'+th('Дата')+th('Категорія')+th('Нотатка')+th('Сума','num')+th('<span class="visually-hidden">Дії</span>')+'</tr></thead><tbody>'+E.expenses.map(x=>'<tr><td>'+esc(new Intl.DateTimeFormat('uk-UA',{day:'numeric',month:'short'}).format(C.parseDate(x.date)))+'</td><td>'+esc(x.category)+'</td><td>'+(esc(x.note||'')||'<span class="muted">—</span>')+'</td><td class="num">'+fmt(x.amount)+'</td><td class="row-action">'+b('Змінити','edit-expense',x.id,'tiny')+'</td></tr>').join('')+'</tbody></table></div>':empty('У цьому місяці витрат ще немає. Додайте оренду, матеріали, комунальні й інше, і тут з’явиться прибуток.')));
 const tabs=[['pay','Зарплати'],['sales','Послуги'],['costs','Витрати']],tabBar='<div class="eco-tabs" role="tablist" aria-label="Розділи економіки">'+tabs.map(([k,l])=>'<button type="button" role="tab" class="eco-tab" data-act="eco-tab" data-id="'+k+'" aria-selected="'+(ecoTab===k)+'">'+l+(k==='pay'?'<small>'+fmt(E.salaries)+'</small>':k==='sales'?'<small>'+E.count+' шт.</small>':'<small>'+fmt(E.spent)+'</small>')+'</button>').join('')+'</div>';
 return head('Економіка','Зарплати, виручка, витрати й прибуток за місяць.',switcher)+pending+kpis+tabBar+({pay:salary,sales:svc,costs:exp}[ecoTab]||salary);
}
function expenseDialog(old){openDialog(old?'Змінити витрату':'Нова витрата',form('expense',old?.id,field('Дата',input('date','date',old?.date||(today().startsWith(ecoMonth)?today():ecoMonth+'-01'),'required'))+field('Категорія',select('category',[...new Set([...C.categories,old?.category].filter(Boolean))].map(c=>opt(c,c,old?.category||'Оренда')).join('')))+field('Сума, грн',input('amount','number',old?.amount??'','min="0.01" max="1000000000" step="0.01" required'))+field('Нотатка',input('note','text',old?.note||'','maxlength="200"'),true)+(old?'<div class="full">'+b('Видалити витрату','del-expense',old.id,'danger')+'</div>':'')))}
function settings(){
 const server=window.SalonServer;
 const hours=panel('<h2>Години салону</h2><p class="sub">Ці години обмежують запис навіть тоді, коли майстер має довшу зміну.</p><form data-form="hours"><div class="scroller"><div class="schedule-inner simple">'+C.DAYS.map((d,i)=>rangeEditor(i,d,S.hours[i],false)).join('')+'</div></div>'+saveButton()+'</form>');
 const sh=C.shiftOf(S),perWeek=sh.days.filter(Boolean).length*C.shiftMinutes(sh);
 const shiftPanel=panel('<h2>Стандартна робоча зміна</h2><p class="sub">Нові співробітники отримують такий графік, а за ним рахується норма годин в «Економіці». Зараз: '+hoursText(perWeek)+' на тиждень.</p><form data-form="shift"><fieldset><legend>Робочі дні</legend><div class="checklist">'+C.DAYS.map((d,i)=>'<label><input type="checkbox" name="day" value="'+i+'" '+(sh.days[i]?'checked':'')+'> '+d+'</label>').join('')+'</div></fieldset><div class="form-grid">'+field('Початок',input('from','time',C.time(sh.from),'required'))+field('Кінець',input('to','time',C.time(sh.to),'required'))+field('Перерва з',input('pauseFrom','time',sh.pause?C.time(sh.pause.from):''))+field('Перерва до',input('pauseTo','time',sh.pause?C.time(sh.pause.to):''))+'</div>'+saveButton()+'</form>');
 const backup=panel('<h2>Резервна копія</h2><p class="sub">'+(server?'Сервер автоматично зберігає попередні версії. ':'Зміни зберігаються в цьому браузері, без сервера. ')+'Експорт дає змогу перенести або відновити дані. Файл може містити телефони клієнтів.</p><div class="actions">'+b('Експорт JSON','export','','primary')+'<label class="btn" for="restore">Відновити JSON</label><input id="restore" type="file" accept=".json,application/json" hidden></div>');
 const danger=panel('<h2>'+(S.demo?'Почати з чистої бази':'Очистити робочу базу')+'</h2><p class="sub">Це видалить графіки, клієнтів, візити й послуги. За потреби спочатку зробіть експорт.</p>'+b('Очистити базу','reset','','danger'),'danger-zone');
 return head('Налаштування','Години салону, стандартна зміна, '+(server?'доступ команди ':'')+'та резервна копія.')+'<div class="stack"><div class="stack cards">'+hours+shiftPanel+(server?server.teamHTML():'')+backup+'</div>'+danger+'</div>';
}
function scheduleNote(type){if(type==='book')return 'Запис збережено.';const n=['hours','shifts','override'].includes(type)?C.impacted(S).length:0;return n?'Збережено. Є конфлікти з записами: '+n+'. Їх видно в календарі й у «Команді».':'Зміни збережено.'}
function conflictBanner(){const n=C.impacted(S).length;return n?'<div class="notice conflict-note" role="alert"><span><strong>'+n+' '+(n===1?'запис не збігається':'записів не збігаються')+' з графіком.</strong> Зв’яжіться з клієнтами й перенесіть їх вручну.</span>'+b('Показати конфлікти','show-conflicts','','tiny')+'</div>':''}
function conflictList(){
 const chip=t=>'<span class="chip-s">'+esc(t)+'</span>';
 return '<p class="sub">Система нічого не переносить сама. Зв’яжіться з клієнтом, домовтеся про новий час і перенесіть запис вручну.</p><div class="conflict-list">'+C.conflicts(S).map(x=>{const a=x.booking,c=find(S.clients,a.clientId);return '<article class="conflict"><div class="conflict-head"><strong>'+esc(dateLabel(a.date))+' · '+C.time(a.start)+'–'+C.time(a.start+a.duration)+'</strong><span class="badge bad">'+esc(x.reason)+'</span></div><p>'+esc(c?.name||'—')+' · <span class="phone">'+esc(c?.phone||'')+'</span> · '+esc(a.serviceName)+' · '+esc(nameOf(S.staff,a.staffId))+'</p><div class="suggest"><span class="muted">Інший майстер цього дня:</span>'+(x.others.map(o=>chip(o.name+' · '+C.time(o.start))).join('')||'<span class="muted">вільних немає</span>')+'</div><div class="suggest"><span class="muted">Цей майстер вільний:</span>'+(x.days.map(d=>chip(dayShort(d.date)+' · '+C.time(d.start))).join('')||'<span class="muted">найближчими тижнями немає</span>')+'</div><div class="actions">'+b('Відкрити запис','edit-book',a.id,'tiny')+'</div></article>'}).join('')+'</div>';
}
function openDialog(title,body){db.innerHTML='<div class="dialog-head"><h2 id="dialog-title">'+title+'</h2>'+b('Закрити','close','','tiny')+'</div>'+body;if(!dlg.open)dlg.showModal()}
function form(type,id,body,saveLabel='Зберегти'){return '<form data-form="'+type+'" data-id="'+esc(id||'')+'"><div class="form-grid">'+body+'</div><div class="error" role="alert"></div><div class="form-actions">'+b('Назад','close')+'<button class="btn primary">'+saveLabel+'</button></div></form>'}
function bookingDialog(old=null,staffId='',start=null){
 if(!masters().length||!S.services.length)return openDialog('Потрібні майстер і послуга','<p class="sub">Додайте майстра й послугу у відповідних розділах.</p><div class="actions"><a class="btn" href="#staff" data-act="close">Майстри</a><a class="btn" href="#services" data-act="close">Послуги</a></div>');
 const choice=old?.serviceId||S.services.find(x=>x.staffIds.includes(staffId))?.id||S.services[0].id;
 const m=old?.staffId||staffId||find(S.services,choice).staffIds[0]||'';
 const d=old?.date||picked;
 const initial=old?.start??start??C.free(S,m,d,find(S.services,choice).duration)[0]??(C.venue(S,d)?.from??540);
 const client=old?.clientId||'';
 const x=old?status(old)+' <span class="muted">'+esc(old.serviceName)+' · '+old.duration+' хв · '+fmt(old.price)+'</span>':'';
 openDialog(old?'Редагувати запис':'Новий запис',x+form('book',old?.id,
 field('Клієнт',select('clientId',opt('','Виберіть клієнта',client)+opt('__new','+ Новий клієнт',client)+S.clients.slice().sort((a,b)=>a.name.localeCompare(b.name,'uk')).map(c=>opt(c.id,c.name+' · '+c.phone,client)).join('')),true)+
 '<div id="new-client-fields" class="form-grid full" hidden>'+field('Ім’я',input('inlineName','text','','maxlength="120"'))+field('Телефон',input('inlinePhone','tel','','maxlength="40"'))+'</div>'+
 field('Послуга',select('serviceId',S.services.map(x=>opt(x.id,x.name+' · '+x.duration+' хв',choice)).join('')))+field('Майстер',select('staffId',opt('','Виберіть майстра',m)+masters().map(x=>opt(x.id,x.name,m)).join('')))+
 field('Дата',input('date','date',d,'required'))+field('Початок',input('start','time',C.time(initial),'required'))+
 field('Статус',select('status',Object.entries(C.statuses).map(([k,v])=>opt(k,v,old?.status||'booked')).join('')),true)+
 '<div class="full"><div id="slot-hints" class="slots"></div></div>',old?'Зберегти зміни':'Створити запис'));
 if(!client&&!S.clients.length)db.querySelector('[name=clientId]').value='__new';
 bookingFields(db.querySelector('form'),old);
}
function bookingFields(f,old){
 const inf=f.querySelector('#new-client-fields'), newClient=f.elements.clientId.value==='__new';
 inf.hidden=!newClient; inf.style.display=newClient?'grid':'none';
 f.elements.inlineName.required=newClient;f.elements.inlinePhone.required=newClient;
 const srv=find(S.services,f.elements.serviceId.value);
 const validStaff=x=>srv?.staffIds.includes(x.id)||(old?.serviceId===srv?.id&&old?.staffId===x.id);
 const m=f.elements.staffId, prev=m.value;
 m.innerHTML=opt('','Виберіть майстра','')+masters().filter(validStaff).map(x=>opt(x.id,x.name,prev)).join('');
 if(!m.value&&m.options.length===2)m.selectedIndex=1;
 const d=f.elements.date.value, dur=old&&old.serviceId===srv?.id?old.duration:srv?.duration;
 const slots=dur&&C.dateOK(d)&&m.value?C.free(old?{...S,bookings:S.bookings.filter(a=>a.id!==old.id)}:S,m.value,d,dur):[];
 f.querySelector('#slot-hints').innerHTML=slots.length?'<span class="muted">Найближчі слоти:</span>'+slots.slice(0,8).map(n=>b(C.time(n),'use-time',C.time(n),'tiny')).join(''):'<span class="muted">'+(m.value?'Готових слотів на цю дату не знайдено.':'Виберіть майстра для підказок часу.')+'</span>';
}
function clientDialog(old){openDialog(old?'Редагувати клієнта':'Новий клієнт',form('client',old?.id,field('Ім’я',input('name','text',old?.name||'','required maxlength="120"'))+field('Телефон',input('phone','tel',old?.phone||'','required maxlength="40"'))))}
function clientCard(id){const c=find(S.clients,id);if(!c)return;const hist=S.bookings.filter(a=>a.clientId===id).sort((a,b)=>b.date.localeCompare(a.date)||b.start-a.start);
 openDialog(esc(c.name),'<p>'+esc(c.phone)+' '+b('Редагувати','edit-client',id,'tiny')+'</p><h3>Історія візитів</h3>'+(hist.map(a=>'<div class="notice">'+esc(dateLabel(a.date))+' · '+C.time(a.start)+' · '+esc(a.serviceName)+' '+status(a)+'</div>').join('')||empty('Візитів ще немає.')))}
function staffDialog(old){openDialog(old?'Редагувати співробітника':'Новий співробітник',form('staff',old?.id,field('Ім’я',input('name','text',old?.name||'','required maxlength="120"'))+field('Посада',select('role',Object.entries(C.roles).map(([k,l])=>opt(k,l,old?.role||'master')).join('')))+field('Колір',input('color','color',old?.color||'#276958'))+field('Ставка, грн за годину',input('rate','number',old?.rate||0,'min="0" max="1000000" step="0.01"'))+field('Відсоток від послуг, %',input('percent','number',old?.percent||0,'min="0" max="100" step="0.1"'))+'<p class="sub full">Для зарплати в «Економіці». 0 означає, що ставки або відсотка немає.</p>'))}
function serviceDialog(old){openDialog(old?'Редагувати послугу':'Нова послуга',form('service',old?.id,field('Назва',input('name','text',old?.name||'','required maxlength="120"'),true)+field('Тривалість, хв',input('duration','number',old?.duration??60,'min="5" max="720" required'))+field('Ціна, грн',input('price','number',old?.price??0,'min="0" max="1000000" step="0.01" required'))+'<fieldset class="full"><legend>Хто виконує</legend><div class="checklist">'+(masters().map(x=>'<label><input type="checkbox" name="eligible" value="'+esc(x.id)+'" '+((old?old.staffIds.includes(x.id):masters().length===1)?'checked':'')+'> '+esc(x.name)+'</label>').join('')||'<span class="muted">Спершу додайте майстра в розділі «Майстри».</span>')+'</div></fieldset>'))}
function getRange(f,i,pauses){if(!f.get('on'+i))return null;const a=C.min(f.get('from'+i)),z=C.min(f.get('to'+i)),p=f.get('pauseFrom'+i),q=f.get('pauseTo'+i);const r=C.row(a,z,pauses&&(p||q)?C.row(C.min(p),C.min(q)):null);if(!C.shiftOK(r))throw Error('Зміна має закінчуватися після початку, а перерва має бути повністю всередині зміни.');return r}
function cleanClient(next,name,phone,excluded=''){name=String(name||'').trim();phone=String(phone||'').trim();const normalized=C.phone(phone);if(!name||normalized.length<7||normalized.length>15)throw Error('Вкажіть ім’я та коректний телефон (7–15 цифр).');const old=next.clients.find(x=>x.id!==excluded&&C.phone(x.phone)===normalized);if(old)throw Error('Такий номер вже є у клієнта '+old.name+'. Виберіть наявну картку.');return {name,phone}}
document.addEventListener('submit',async e=>{
 const f=e.target;if(!f.dataset.form)return;e.preventDefault();
 if(f.dataset.saving)return;f.dataset.saving='yes';const submitter=f.querySelector('button[type=submit],button:not([type])');if(submitter)submitter.disabled=true;
 const type=f.dataset.form,id=f.dataset.id,fd=new FormData(f),next=clone(S);
 try{
 if(type==='hours'){next.hours=C.DAYS.map((_,i)=>getRange(fd,i,false))}
 if(type==='shifts'){find(next.staff,id).week=C.DAYS.map((_,i)=>getRange(fd,i,true))}
 if(type==='override'){find(next.staff,id).overrides[special]=getRange(fd,0,true)}
 if(type==='staff-services'){const on=new Set(fd.getAll('eligible'));for(const x of next.services){const had=x.staffIds.includes(id),want=on.has(x.id);if(had&&!want){if(x.staffIds.length===1)throw Error('Послугу «'+x.name+'» виконує лише цей майстер. Спершу призначте іншого в «Послугах».');x.staffIds=x.staffIds.filter(y=>y!==id)}else if(!had&&want)x.staffIds.push(id)}}
 if(type==='client'){const v={id:id||C.id(),...cleanClient(next,fd.get('name'),fd.get('phone'),id)};if(id)Object.assign(find(next.clients,id),v);else next.clients.push(v)}
 if(type==='staff'){const name=String(fd.get('name')).trim();if(!name)throw Error('Вкажіть ім’я співробітника.');const role=Object.hasOwn(C.roles,fd.get('role'))?fd.get('role'):'master';const color=fd.get('color'),rate=Number(fd.get('rate')||0),percent=Number(fd.get('percent')||0);if(!(rate>=0&&rate<=1000000)||!(percent>=0&&percent<=100))throw Error('Ставка має бути від 0, а відсоток від 0 до 100.');if(id){const old=find(next.staff,id);if(role!=='master'&&C.bookable(old)&&(next.bookings.some(x=>x.staffId===id)||next.services.some(x=>x.staffIds.includes(id))))throw Error('У майстра є записи або послуги. Спершу приберіть їх, потім змініть посаду.');Object.assign(old,{name,color,rate,percent,role})}else{const sh=C.shiftOf(next),v={id:C.id(),name,role,color,rate,percent,week:sh.days.map(on=>on?C.row(sh.from,sh.to,sh.pause):null),overrides:{}};next.staff.push(v);scheduler=v.id}}
 if(type==='service'){const name=String(fd.get('name')).trim(),staffIds=fd.getAll('eligible');if(!name||!staffIds.length)throw Error('Вкажіть назву і принаймні одного майстра.');const v={id:id||C.id(),name,duration:Number(fd.get('duration')),price:Number(fd.get('price')),staffIds};if(id)Object.assign(find(next.services,id),v);else next.services.push(v)}
 if(type==='shift'){const days=C.DAYS.map((_,i)=>fd.getAll('day').includes(String(i))),from=C.min(fd.get('from')),to=C.min(fd.get('to')),pf=fd.get('pauseFrom'),pt=fd.get('pauseTo'),pause=pf||pt?{from:C.min(pf),to:C.min(pt)}:null;if(!days.some(Boolean)||!C.shiftOK(C.row(from,to,pause)))throw Error('Вкажіть робочі дні, початок раніше кінця й перерву всередині зміни.');next.shift={days,from,to,pause}}
 if(type==='expense'){const amount=Number(fd.get('amount')),date=fd.get('date'),category=String(fd.get('category')||'').trim(),note=String(fd.get('note')||'').trim();if(!(amount>0))throw Error('Вкажіть суму більше нуля.');if(!C.dateOK(date)||!category)throw Error('Вкажіть дату та категорію.');next.expenses=next.expenses||[];const v={id:id||C.id(),date,category,amount:C.money(amount),note};if(id)Object.assign(find(next.expenses,id),v);else next.expenses.push(v);if(date.slice(0,7)!==ecoMonth)ecoMonth=date.slice(0,7)}
 if(type==='book'){
  const serviceId=fd.get('serviceId'),srv=find(next.services,serviceId),old=find(next.bookings,id);
  const staffId=fd.get('staffId'),date=fd.get('date'),start=C.min(fd.get('start')),stat=fd.get('status');
  let clientId=fd.get('clientId');if(!clientId)throw Error('Виберіть наявного клієнта або створіть нового.');
  if(clientId==='__new'){const c={id:C.id(),...cleanClient(next,fd.get('inlineName'),fd.get('inlinePhone'))};next.clients.push(c);clientId=c.id}
  if(!srv||!staffId)throw Error('Виберіть послугу та майстра.');
  if(!srv.staffIds.includes(staffId)&&!(old?.staffId===staffId&&old?.serviceId===serviceId))throw Error('Майстер не виконує цю послугу.');
  if(!old&&!C.active({status:stat}))throw Error('Новий запис має бути запланованим або підтвердженим.');
  const snap=old?.serviceId===serviceId?old:{duration:srv.duration,serviceName:srv.name,price:srv.price};
  const v={id:id||C.id(),clientId,staffId,serviceId,date,start,status:stat,duration:snap.duration,serviceName:snap.serviceName,price:snap.price};
  const shifted=!old||old.date!==date||old.start!==start||old.staffId!==staffId||old.serviceId!==serviceId;
  if(C.occupies(v)&&(shifted||!C.occupies(old))){const p=C.slotProblem(next,v);if(p)throw Error(p)}
  if(old)Object.assign(old,v);else next.bookings.push(v);
  picked=date;
 }
 if(window.SalonServer)await saveServer(next);else save(next);if(dlg.open)dlg.close();render();notify(scheduleNote(type));
 }catch(error){err(f,error.message||'Не вдалося зберегти зміни.')}finally{delete f.dataset.saving;if(submitter)submitter.disabled=false}
});
document.addEventListener('click',async e=>{
 const btn=e.target.closest('[data-act]');if(!btn)return;
 const a=btn.dataset.act,v=btn.dataset.id;
 try{
 switch(a){
 case 'prev':picked=C.add(picked,-step());render();break;
 case 'next':picked=C.add(picked,step());render();break;
 case 'view':calView=v;render();break;
 case 'open-day':picked=v;calView='day';render();break;
 case 'edit-day':{const [m,d]=v.split('|');scheduler=m;special=d;if(page()!=='staff')location.hash='staff';else render();setTimeout(()=>$('[data-form=override]')?.scrollIntoView({block:'center'}),80);break}
 case 'today':picked=today();render();break;
 case 'close':dlg.close();break;
 case 'new-book':bookingDialog();break;
 case 'first-book':{let m;for(let i=0;i<14&&!m;i++){const d=C.add(today(),i);m=masters().find(x=>S.services.some(v=>v.staffIds.includes(x.id)&&C.free(S,x.id,d,v.duration).length));if(m)picked=d}render();bookingDialog(null,m?.id||'');break}
 case 'pick-staff':scheduler=v;render();$('.staff-item[aria-current]')?.focus();break;
 case 'slot':{const [m,n]=v.split('|');bookingDialog(null,m,Number(n));break}
 case 'edit-book':bookingDialog(find(S.bookings,v));break;
 case 'use-time':db.querySelector('[name=start]').value=v;break;
 case 'eco-tab':ecoTab=v;render();break;
 case 'eco-prev':ecoMonth=C.monthShift(ecoMonth,-1);render();break;
 case 'eco-next':ecoMonth=C.monthShift(ecoMonth,1);render();break;
 case 'eco-last':ecoMonth=C.monthShift(today().slice(0,7),-1);render();break;
 case 'eco-open':ecoOpen.has(v)?ecoOpen.delete(v):ecoOpen.add(v);render();[...document.querySelectorAll('.eco-toggle')].find(x=>x.dataset.id===v)?.focus();break;
 case 'new-expense':expenseDialog();break;
 case 'edit-expense':expenseDialog(find(S.expenses||[],v));break;
 case 'del-expense':{const n=clone(S);n.expenses=n.expenses.filter(x=>x.id!==v);if(window.SalonServer)await saveServer(n);else save(n);dlg.close();render();notify('Витрату видалено.');break}
 case 'show-conflicts':openDialog('Конфлікти графіка',conflictList());break;
 case 'new-staff':staffDialog();break;
 case 'edit-staff':staffDialog(find(S.staff,v));break;
 case 'new-client':clientDialog();break;
 case 'edit-client':clientDialog(find(S.clients,v));break;
 case 'client-card':clientCard(v);break;
 case 'new-service':serviceDialog();break;
 case 'edit-service':serviceDialog(find(S.services,v));break;
 case 'clear-special':{const n=clone(S);delete find(n.staff,v).overrides[special];if(window.SalonServer)await saveServer(n);else save(n);render();notify('Застосовано тижневий графік.');break}
 case 'export':{const u=URL.createObjectURL(new Blob([JSON.stringify(S,null,2)],{type:'application/json'}));const l=document.createElement('a');l.href=u;l.download='salon-crm-'+today()+'.json';l.click();setTimeout(()=>URL.revokeObjectURL(u),1000);break}
 case 'reset':openDialog('Очистити базу?','<p>Всі локальні записи буде видалено. Резервна копія дозволить їх відновити.</p><div class="form-actions">'+b('Назад','close')+b('Так, очистити','reset-confirm','','danger')+'</div>');break;
 case 'server-demo':if(window.SalonServer&&S.staff.length===0){await saveServer(C.sample());location.hash='calendar';render();notify('Завантажено вигадані дані.')}break;
 case 'reset-confirm':if(window.SalonServer)await saveServer(C.empty());else save(C.empty());dlg.close();location.hash='calendar';render();notify('Базу очищено.');break;
 }
 }catch(error){const f=btn.closest('form');if(f)err(f,error.message);else notify(error.message)}
});
document.addEventListener('input',e=>{if(e.target.name==='search'){search=e.target.value;$('#client-list').innerHTML=clientList()}});
document.addEventListener('change',async e=>{
 const n=e.target.name,v=e.target.value;
 if(n==='picked'&&C.dateOK(v)){picked=v;render()}
 if(n==='special'&&C.dateOK(v)){special=v;render()}
 if(n==='staffFilter'){filter=v;render()}
 const f=e.target.closest('[data-form=book]');if(f&&['clientId','serviceId','staffId','date'].includes(n))bookingFields(f,find(S.bookings,f.dataset.id));
 if(e.target.id==='restore'&&e.target.files[0]){
  try{const file=e.target.files[0];if(file.size>8000000)throw Error('Файл завеликий.');const next=JSON.parse(await file.text());if(!C.valid(next))throw Error('Це не резервна копія Salon CRM або файл пошкоджено.');if(!confirm('Замінити поточну базу цією копією?'))return;if(window.SalonServer)await saveServer(next);else save(next);render();notify('Дані відновлено.')}catch(er){notify(er.message)}finally{e.target.value=''}
 }
});
window.salonFresh=(data)=>{S=data};
window.salonRefresh=(data)=>{S=data;render()};
addEventListener('hashchange',render);addEventListener('resize',fitCalendar);setInterval(nowLine,30000);
render();

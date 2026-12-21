'use strict';
// Команда та графіки.
function teamSchedule(){
 const days=Array.from({length:7},(_,i)=>C.add(monday(picked),i)),clash=C.impacted(S),own=can('teamEdit'),now=today();
 const head=days.map(d=>'<th scope="col"'+(d===now?' class="today"':'')+'><span>'+C.DAYS[C.day(d)]+'</span><small>'+d.slice(8)+'.'+d.slice(5,7)+'</small></th>').join('');
 const salon='<tr class="salon-row"><th scope="row">Години салону</th>'+days.map(d=>{const h=C.venue(S,d);return '<td>'+(h?C.time(h.from)+'–'+C.time(h.to):'<span class="muted">зачинено</span>')+'</td>'}).join('')+'<td></td></tr>';
 const shown=S.staff.filter(x=>(!x.left||x.left>=days[0])&&(can('teamView')||x.id===window.SalonServer.user.card));
 const rows=shown.map(x=>{
  let total=0;
  const cells=days.map(d=>{
   if(x.left&&d>x.left)return '<td class="off"><span class="off-label">Звільнено</span></td>';
   const w=C.staffShift(S,x.id,d),exc=Object.hasOwn(x.overrides,d),n=S.bookings.filter(a=>a.staffId===x.id&&a.date===d&&C.occupies(a)).length,bad=clash.filter(a=>a.staffId===x.id&&a.date===d).length;
   if(w)total+=C.shiftMinutes(w);
   const inner=(w?'<strong>'+C.time(w.from)+'–<wbr>'+C.time(w.to)+'</strong>':'<span class="off-label">Вих<span>ідний</span></span>')+(exc?'<small class="tag">разово</small>':'')+(C.bookable(x)&&n?'<small>'+C.plural(n,['запис','записи','записів']).replace(' ','<span> ')+'</span></small>':'')+(bad?'<small class="tag bad">конфлікт: '+bad+'</small>':'');
   const pause=w?.pause?'перерва '+times(w.pause):'';
   return '<td title="'+pause+'" class="'+(w?'on':'off')+(exc?' exc':'')+(bad?' clash':'')+(d===now?' today':'')+'">'+(own?'<button type="button" class="day-cell" data-act="edit-day" data-id="'+esc(x.id+'|'+d)+'" aria-label="'+esc(x.name+', '+dayShort(d)+': змінити зміну'+(pause?', '+pause:''))+'">'+inner+'</button>':inner)+'</td>';
  }).join('');
  const name='<span class="dot" style="background:'+x.color+'"></span><span class="who"><b>'+esc(x.name)+'</b><small>'+esc(C.roles[x.role||'master'])+'</small></span>';
  return '<tr><th scope="row">'+(own?'<button type="button" class="name-pick" data-act="pick-staff" data-id="'+esc(x.id)+'">'+name+'</button>':name)+'</th>'+cells+'<td class="num"><b>'+hoursText(total)+'</b></td></tr>';
 }).join('');
 return '<div class="scroller"><table class="team-week"><thead><tr><th scope="col">Співробітник</th>'+head+'<th scope="col" class="num">За тиждень</th></tr></thead><tbody>'+salon+rows+'</tbody></table></div><p class="sub">'+(own?'Натисніть на клітинку, щоб змінити зміну цього дня. ':'')+'«Разово» означає, що графік змінено лише на цю дату. Години салону обмежують запис, але не графік адміністраторів і прибиральників.</p>';
}
const teamNav=()=>'<div class="controls">'+b('‹','prev','','icon-btn')+b('›','next','','icon-btn')+b('Цей тиждень','today')+'<span class="range-label">'+weekLabel()+'</span></div>';
function staffPage(){
 const m=find(S.staff,scheduler)||S.staff.find(x=>!x.left)||S.staff[0];
 scheduler=m?.id||'';
 const top=head('Команда','Графік роботи кожного співробітника: майстрів, адміністраторів, прибиральників.',can('teamEdit')&&isOwner()?b('+ Співробітник','new-staff','','primary pinned'):'');
 if(!m)return top+panel(empty('Ще немає співробітників. Додайте першого, і тут з’явиться його графік.'));
 const clash=C.impacted(S).length?panel('<h2>Конфлікти графіка</h2>'+conflictList(),'conflicts'):'';
 if(!can('teamEdit'))return top+clash+panel('<div class="line team-line"><h2>Графік команди</h2>'+teamNav()+'</div>'+teamSchedule(),'team-panel');
 const list='<div class="staff-list" role="group" aria-label="Співробітник">'+S.staff.map(x=>'<button type="button" class="staff-item" data-act="pick-staff" data-id="'+esc(x.id)+'"'+(x===m?' aria-current="true"':'')+'><span class="dot" style="background:'+x.color+'"></span>'+esc(x.name)+(x.left?' <small>звільнено</small>':'')+'</button>').join('')+'</div>';
 const week=panel('<h2>Тижневий графік</h2><p class="sub">'+(C.bookable(m)?'Запис можливий лише в межах годин салону: '+esc(hoursSummary()||'зараз зачинено')+'.':'Робочі години цього співробітника.')+' На зарплату зміна впливає з сьогодні.</p><form data-form="shifts" data-id="'+esc(m.id)+'"><div class="scroller"><div class="schedule-inner">'+C.DAYS.map((d,i)=>rangeEditor(i,d,m.week[i],true)).join('')+'</div></div>'+saveButton('')+'</form>');
 const override=panel('<h2>Разова зміна: вихідний, відпустка, інші години</h2><p class="sub">Діє тільки на обрану дату, тижневий графік не змінюється. Щоб дати вихідний, зніміть «Працює»; відпустку позначайте по днях. Якщо на дату вже є записи, система покаже конфлікт.</p><div class="controls">'+input('special','date',special,'aria-label="Дата разової зміни"')+'<span class="badge">'+(Object.hasOwn(m.overrides,special)?'Цей день змінено':'Як щотижня')+'</span></div><form data-form="override" data-id="'+esc(m.id)+'"><div class="scroller"><div class="schedule-inner">'+rangeEditor(0,'Дата',C.staffShift(S,m.id,special),true)+'</div></div><div class="error" role="alert"></div><div class="form-actions">'+(Object.hasOwn(m.overrides,special)?b('Повернути тижневий графік','clear-special',m.id):'')+'<button class="btn">Зберегти на цей день</button></div></form>');
 const skills=C.bookable(m)?panel('<h2>Послуги майстра</h2>'+(S.services.length?'<p class="sub">Позначте, що виконує майстер.</p><form data-form="staff-services" data-id="'+esc(m.id)+'"><div class="checklist">'+S.services.map(x=>'<label><input type="checkbox" name="eligible" value="'+esc(x.id)+'" '+(x.staffIds.includes(m.id)?'checked':'')+'> '+esc(x.name)+'</label>').join('')+'</div>'+saveButton('')+'</form>':'<p class="sub">Послуг ще немає.</p><div class="actions"><a class="btn" href="#services">Перейти до послуг</a></div>')):'';
 return top+clash+panel('<div class="line team-line"><h2>Графік команди</h2>'+teamNav()+'</div>'+teamSchedule(),'team-panel')+'<div class="staff-manage stack">'+list+'<div class="line staff-title"><h2><span class="dot" style="background:'+m.color+'"></span> '+esc(m.name)+' <span class="badge">'+esc(C.roles[m.role||'master'])+'</span></h2>'+'<div class="controls">'+b('Редагувати','edit-staff',m.id,'tiny')+(isOwner()&&!m.left?b('Звільнити','dismiss-staff',m.id,'tiny danger'):'')+'</div></div>'+(m.phone||m.telegram?'<p class="sub">'+esc([m.phone,m.telegram].filter(Boolean).join(' · '))+'</p>':'')+'<div class="stack cards">'+(m.left?panel('<p class="sub">Звільнено '+esc(dayShort(m.left))+'. Вхід вимкнено, історія записів і зарплати збережена.</p>'):week+override+skills)+'</div></div>';
}
async function staffDialog(old){
 if(!old&&!isOwner())return notify('Нового працівника додає власник.');
 const roles=!old&&window.SalonServer?await window.SalonServer.roles():null;
 const account=roles?field('Логін',input('login','text','','required pattern="[A-Za-z0-9][A-Za-z0-9_.\\-]{2,31}" maxlength="32" autocomplete="off"'))+field('Початковий пароль, від 12 символів',input('password','password','','required minlength="12" maxlength="160" autocomplete="new-password"'))+field('Роль доступу','<select name="access" required>'+opt('','Оберіть роль','')+roles.map(r=>opt(r.id,r.name,'master')).join('')+'</select>'):'';
 openDialog(old?'Редагувати співробітника':'Новий співробітник',form('staff',old?.id,field('Ім’я',input('name','text',old?.name||'','required maxlength="120"'))+account+field('Телефон',input('phone','tel',old?.phone||'','maxlength="40"'))+field('Telegram',input('telegram','text',old?.telegram||'','maxlength="40"'))+field('Посада',select('role',Object.entries(C.roles).map(([k,l])=>opt(k,l,old?.role||'master')).join('')))+field('Колір',input('color','color',old?.color||'#276958'))+(isOwner()?field('Пріоритет у записі (1 — перший)',input('priority','number',old?.priority||'','min="1" max="99" step="1" placeholder="без пріоритету"')):'')+(can('economy')?field('Ставка, грн за годину',input('rate','number',old?.rate||0,'min="0" max="1000000" step="0.01"'))+field('Відсоток від послуг, %',input('percent','number',old?.percent||0,'min="0" max="100" step="0.1"'))+'<p class="sub full">Для зарплати в «Економіці». 0 означає, що ставки або відсотка немає. Зміна діє з сьогодні, минулі дні рахуються за попередніми значеннями.</p>':'')))}
forms['shifts']=(fd,next,id)=>{const v=find(next.staff,id),was={...v};v.week=C.DAYS.map((_,i)=>getRange(fd,i,true));Object.assign(v,C.keepSchedule(was,v,'week',today()))};
forms['override']=(fd,next,id)=>{find(next.staff,id).overrides[special]=getRange(fd,0,true)};
forms['staff-services']=(fd,next,id)=>{const on=new Set(fd.getAll('eligible'));for(const x of next.services){const had=x.staffIds.includes(id),want=on.has(x.id);if(had&&!want){if(x.staffIds.length===1)throw Error('Послугу «'+x.name+'» виконує лише цей майстер. Спершу призначте іншого в «Послугах».');x.staffIds=x.staffIds.filter(y=>y!==id)}else if(!had&&want)x.staffIds.push(id)}};
forms['staff']=(fd,next,id)=>{const name=String(fd.get('name')).trim();if(!name)throw Error('Вкажіть ім’я співробітника.');const role=Object.hasOwn(C.roles,fd.get('role'))?fd.get('role'):'master';const color=fd.get('color'),rate=Number(fd.get('rate')||0),percent=Number(fd.get('percent')||0);if(!(rate>=0&&rate<=1000000)||!(percent>=0&&percent<=100))throw Error('Ставка має бути від 0, а відсоток від 0 до 100.');if(id){const old=find(next.staff,id),was={...old};if(role!=='master'&&C.bookable(old)&&(next.bookings.some(x=>x.staffId===id)||next.services.some(x=>x.staffIds.includes(id))))throw Error('У майстра є записи або послуги. Спершу приберіть їх, потім змініть посаду.');Object.assign(old,{name,color,rate,percent,role});const {payHistory}=C.keepRates(was,old,today());if(payHistory)old.payHistory=payHistory;contacts(old,fd)}else{const sh=C.shiftOf(next),v={id:C.id(),name,role,color,rate,percent,week:sh.days.map(on=>on?C.row(sh.from,sh.to,sh.pause):null),overrides:{}};contacts(v,fd);next.staff.push(v);
 if(window.SalonServer){const login=String(fd.get('login')).trim().toLowerCase();if(next.staff.some(m=>m.login===login))throw Error('Цей логін уже існує.');v.login=login;if(!C.valid(next))throw Error('Перевірте логін: 3–32 латинські символи.');window.SalonServer.account={name:login,password:fd.get('password'),role:fd.get('access')}}
 scheduler=v.id}};
const contacts=(v,fd)=>{if(isOwner()){const n=Math.floor(Number(fd.get('priority')));if(n>=1&&n<=99)v.priority=n;else delete v.priority}for(const k of ['phone','telegram']){const x=String(fd.get(k)||'').trim();if(x)v[k]=x;else delete v[k]}};
Object.assign(actions,{
 'edit-day':v=>{const [m,d]=v.split('|');scheduler=m;special=d;if(page()!=='staff')location.hash='staff';else render();setTimeout(()=>$('[data-form=override]')?.scrollIntoView({block:'center'}),80)},
 'pick-staff':(v,btn)=>{const jump=btn?.classList.contains('name-pick');scheduler=v;if(page()!=='staff')location.hash='staff';else render();setTimeout(()=>{$('.staff-item[aria-current]')?.focus({preventScroll:jump});if(jump)$('.staff-manage')?.scrollIntoView({block:'start'})},80)},
 'new-staff':()=>staffDialog(),
 'dismiss-staff':v=>openDialog('Звільнити?','<p>'+esc(find(S.staff,v).name)+': вхід вимкнеться одразу, із завтра змін не буде. Записи й зарплата лишаться в історії. Скасувати це не можна.</p><div class="form-actions">'+b('Назад','close')+b('Звільнити','dismiss-confirm',v,'danger')+'</div>'),
 'dismiss-confirm':async v=>{const n=clone(S);find(n.staff,v).left=today();if(window.SalonServer)await saveServer(n);else save(n);dlg.close();render();notify('Працівника звільнено.')},
 'edit-staff':v=>staffDialog(find(S.staff,v)),
 'clear-special':async v=>{const n=clone(S);delete find(n.staff,v).overrides[special];if(window.SalonServer)await saveServer(n);else save(n);render();notify('Застосовано тижневий графік.')}
});
document.addEventListener('change',e=>{
 const access=e.target.name==='role'&&e.target.form?.elements.access;
 if(access)access.value=[...access.options].some(o=>o.value===e.target.value)?e.target.value:'';
 if(e.target.name==='special'&&C.dateOK(e.target.value)){special=e.target.value;render()}
});

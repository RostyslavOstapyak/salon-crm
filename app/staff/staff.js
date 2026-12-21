'use strict';
// Команда та графіки.
function teamSchedule(){
 const days=Array.from({length:7},(_,i)=>C.add(monday(picked),i)),clash=C.impacted(S),own=can('teamEdit'),now=today();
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
const teamNav=()=>'<div class="controls">'+b('‹','prev','','icon-btn')+b('›','next','','icon-btn')+b('Цей тиждень','today')+'<span class="range-label">'+weekLabel()+'</span></div>';
function staffPage(){
 const m=find(S.staff,scheduler)||S.staff[0],open=C.venue(S,today());
 scheduler=m?.id||'';
 const top=head('Команда','Графік роботи кожного співробітника: майстрів, адміністраторів, прибиральників.',can('teamEdit')?b('+ Співробітник','new-staff','','primary'):'');
 if(!m)return top+panel(empty('Ще немає співробітників. Додайте першого, і тут з’явиться його графік.'));
 const clash=C.impacted(S).length?panel('<h2>Конфлікти графіка</h2>'+conflictList(),'conflicts'):'';
 if(!can('teamEdit'))return top+clash+panel('<div class="line team-line"><h2>Графік команди</h2>'+teamNav()+'</div>'+teamSchedule(),'team-panel');
 const list=panel(S.staff.map(x=>{const w=C.staffShift(S,x.id,today());return '<button type="button" class="staff-item" data-act="pick-staff" data-id="'+esc(x.id)+'"'+(x===m?' aria-current="true"':'')+'><strong><span class="dot" style="background:'+x.color+'"></span> '+esc(x.name)+'</strong><span class="sub">'+esc(C.roles[x.role||'master'])+' · '+(C.bookable(x)&&!open?'салон сьогодні зачинено':w?'сьогодні '+times(w):'сьогодні вихідний')+'</span></button>'}).join(''),'staff-list');
 const week=panel('<h2>Тижневий графік</h2><p class="sub">'+(C.bookable(m)?'Запис можливий лише в межах годин салону: '+esc(hoursSummary()||'зараз зачинено')+'.':'Робочі години цього співробітника.')+'</p><form data-form="shifts" data-id="'+esc(m.id)+'"><div class="scroller"><div class="schedule-inner">'+C.DAYS.map((d,i)=>rangeEditor(i,d,m.week[i],true)).join('')+'</div></div>'+saveButton()+'</form>');
 const override=panel('<h2>Виняток на одну дату</h2><p class="sub">Для разової зміни, відпустки або вихідного. Тижневий графік не змінюється. Якщо на цю дату вже є записи, система покаже конфлікт.</p><div class="controls">'+input('special','date',special,'aria-label="Дата винятку"')+'<span class="badge">'+(Object.hasOwn(m.overrides,special)?'Є виняток':'Тижневий графік')+'</span></div><form data-form="override" data-id="'+esc(m.id)+'"><div class="scroller"><div class="schedule-inner">'+rangeEditor(0,'Дата',C.staffShift(S,m.id,special),true)+'</div></div><div class="error" role="alert"></div><div class="form-actions">'+(Object.hasOwn(m.overrides,special)?b('Прибрати виняток','clear-special',m.id):'')+'<button class="btn primary">Зберегти виняток</button></div></form>');
 const skills=C.bookable(m)?panel('<h2>Послуги майстра</h2>'+(S.services.length?'<p class="sub">Позначте, що виконує майстер.</p><form data-form="staff-services" data-id="'+esc(m.id)+'"><div class="checklist">'+S.services.map(x=>'<label><input type="checkbox" name="eligible" value="'+esc(x.id)+'" '+(x.staffIds.includes(m.id)?'checked':'')+'> '+esc(x.name)+'</label>').join('')+'</div>'+saveButton()+'</form>':'<p class="sub">Послуг ще немає.</p><div class="actions"><a class="btn" href="#services">Перейти до послуг</a></div>')):'';
 return top+clash+panel('<div class="line team-line"><h2>Графік команди</h2>'+teamNav()+'</div>'+teamSchedule(),'team-panel')+'<div class="staff-layout">'+list+'<div class="stack"><div class="line staff-title"><h2><span class="dot" style="background:'+m.color+'"></span> '+esc(m.name)+' <span class="badge">'+esc(C.roles[m.role||'master'])+'</span></h2>'+b('Редагувати','edit-staff',m.id,'tiny')+'</div><div class="stack cards">'+week+override+skills+'</div></div></div>';
}
function staffDialog(old){openDialog(old?'Редагувати співробітника':'Новий співробітник',form('staff',old?.id,field('Ім’я',input('name','text',old?.name||'','required maxlength="120"'))+field('Посада',select('role',Object.entries(C.roles).map(([k,l])=>opt(k,l,old?.role||'master')).join('')))+field('Колір',input('color','color',old?.color||'#276958'))+(can('economy')?field('Ставка, грн за годину',input('rate','number',old?.rate||0,'min="0" max="1000000" step="0.01"'))+field('Відсоток від послуг, %',input('percent','number',old?.percent||0,'min="0" max="100" step="0.1"'))+'<p class="sub full">Для зарплати в «Економіці». 0 означає, що ставки або відсотка немає.</p>':'')))}
forms['shifts']=(fd,next,id)=>{find(next.staff,id).week=C.DAYS.map((_,i)=>getRange(fd,i,true))};
forms['override']=(fd,next,id)=>{find(next.staff,id).overrides[special]=getRange(fd,0,true)};
forms['staff-services']=(fd,next,id)=>{const on=new Set(fd.getAll('eligible'));for(const x of next.services){const had=x.staffIds.includes(id),want=on.has(x.id);if(had&&!want){if(x.staffIds.length===1)throw Error('Послугу «'+x.name+'» виконує лише цей майстер. Спершу призначте іншого в «Послугах».');x.staffIds=x.staffIds.filter(y=>y!==id)}else if(!had&&want)x.staffIds.push(id)}};
forms['staff']=(fd,next,id)=>{const name=String(fd.get('name')).trim();if(!name)throw Error('Вкажіть ім’я співробітника.');const role=Object.hasOwn(C.roles,fd.get('role'))?fd.get('role'):'master';const color=fd.get('color'),rate=Number(fd.get('rate')||0),percent=Number(fd.get('percent')||0);if(!(rate>=0&&rate<=1000000)||!(percent>=0&&percent<=100))throw Error('Ставка має бути від 0, а відсоток від 0 до 100.');if(id){const old=find(next.staff,id);if(role!=='master'&&C.bookable(old)&&(next.bookings.some(x=>x.staffId===id)||next.services.some(x=>x.staffIds.includes(id))))throw Error('У майстра є записи або послуги. Спершу приберіть їх, потім змініть посаду.');Object.assign(old,{name,color,rate,percent,role})}else{const sh=C.shiftOf(next),v={id:C.id(),name,role,color,rate,percent,week:sh.days.map(on=>on?C.row(sh.from,sh.to,sh.pause):null),overrides:{}};next.staff.push(v);scheduler=v.id}};
Object.assign(actions,{
 'edit-day':v=>{const [m,d]=v.split('|');scheduler=m;special=d;if(page()!=='staff')location.hash='staff';else render();setTimeout(()=>$('[data-form=override]')?.scrollIntoView({block:'center'}),80)},
 'pick-staff':v=>{scheduler=v;render();$('.staff-item[aria-current]')?.focus()},
 'new-staff':()=>staffDialog(),
 'edit-staff':v=>staffDialog(find(S.staff,v)),
 'clear-special':async v=>{const n=clone(S);delete find(n.staff,v).overrides[special];if(window.SalonServer)await saveServer(n);else save(n);render();notify('Застосовано тижневий графік.')}
});
document.addEventListener('change',e=>{
 if(e.target.name==='special'&&C.dateOK(e.target.value)){special=e.target.value;render()}
});

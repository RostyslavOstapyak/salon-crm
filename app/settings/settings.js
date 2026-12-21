'use strict';
// Налаштування, резервна копія, очищення.
function settings(){
 const server=window.SalonServer;
 const hours=panel('<h2>Години салону</h2><p class="sub">Ці години обмежують запис навіть тоді, коли майстер має довшу зміну.</p><form data-form="hours"><div class="scroller"><div class="schedule-inner simple">'+C.DAYS.map((d,i)=>rangeEditor(i,d,S.hours[i],false)).join('')+'</div></div>'+saveButton()+'</form>');
 const sh=C.shiftOf(S),perWeek=sh.days.filter(Boolean).length*C.shiftMinutes(sh);
 const shiftPanel=panel('<h2>Стандартна робоча зміна</h2><p class="sub">Нові співробітники отримують такий графік, а за ним рахується норма годин в «Економіці». Зараз: '+hoursText(perWeek)+' на тиждень.</p><form data-form="shift"><fieldset><legend>Робочі дні</legend><div class="checklist">'+C.DAYS.map((d,i)=>'<label><input type="checkbox" name="day" value="'+i+'" '+(sh.days[i]?'checked':'')+'> '+d+'</label>').join('')+'</div></fieldset><div class="form-grid">'+field('Початок',input('from','time',C.time(sh.from),'required'))+field('Кінець',input('to','time',C.time(sh.to),'required'))+field('Перерва з',input('pauseFrom','time',sh.pause?C.time(sh.pause.from):''))+field('Перерва до',input('pauseTo','time',sh.pause?C.time(sh.pause.to):''))+'</div>'+saveButton()+'</form>');
 const backup=panel('<h2>Резервна копія</h2><p class="sub">'+(server?'Сервер автоматично зберігає попередні версії. ':'Зміни зберігаються в цьому браузері, без сервера. ')+'Експорт дає змогу перенести або відновити дані. Файл може містити телефони клієнтів.</p><div class="actions">'+b('Експорт JSON','export','','primary')+'<label class="btn" for="restore">Відновити JSON</label><input id="restore" type="file" accept=".json,application/json" hidden></div>');
 const danger=panel('<h2>'+(S.demo?'Почати з чистої бази':'Очистити робочу базу')+'</h2><p class="sub">Це видалить графіки, клієнтів, візити й послуги. За потреби спочатку зробіть експорт.</p>'+b('Очистити базу','reset','','danger'),'danger-zone');
 return head('Налаштування','Години салону, стандартна зміна, '+(server?'доступ команди ':'')+'та резервна копія.')+'<div class="stack"><div class="stack cards">'+hours+shiftPanel+(server?server.teamHTML():'')+backup+'</div>'+danger+'</div>';
}
forms['hours']=(fd,next,id)=>{next.hours=C.DAYS.map((_,i)=>getRange(fd,i,false))};
forms['shift']=(fd,next,id)=>{const days=C.DAYS.map((_,i)=>fd.getAll('day').includes(String(i))),from=C.min(fd.get('from')),to=C.min(fd.get('to')),pf=fd.get('pauseFrom'),pt=fd.get('pauseTo'),pause=pf||pt?{from:C.min(pf),to:C.min(pt)}:null;if(!days.some(Boolean)||!C.shiftOK(C.row(from,to,pause)))throw Error('Вкажіть робочі дні, початок раніше кінця й перерву всередині зміни.');next.shift={days,from,to,pause}};
Object.assign(actions,{
 'export':()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(S,null,2)],{type:'application/json'}));const l=document.createElement('a');l.href=u;l.download='salon-crm-'+today()+'.json';l.click();setTimeout(()=>URL.revokeObjectURL(u),1000)},
 'reset':()=>openDialog('Очистити базу?','<p>Всі локальні записи буде видалено. Резервна копія дозволить їх відновити.</p><div class="form-actions">'+b('Назад','close')+b('Так, очистити','reset-confirm','','danger')+'</div>'),
 'server-demo':async ()=>{if(window.SalonServer&&S.staff.length===0){await saveServer(C.sample());location.hash='calendar';render();notify('Завантажено вигадані дані.')}},
 'reset-confirm':async ()=>{if(window.SalonServer)await saveServer(C.empty());else save(C.empty());dlg.close();location.hash='calendar';render();notify('Базу очищено.')}
});
document.addEventListener('change',async e=>{
 if(e.target.id==='restore'&&e.target.files[0]){
  try{const file=e.target.files[0];if(file.size>8000000)throw Error('Файл завеликий.');const next=JSON.parse(await file.text());if(!C.valid(next))throw Error('Це не резервна копія Salon CRM або файл пошкоджено.');if(!confirm('Замінити поточну базу цією копією?'))return;if(window.SalonServer)await saveServer(next);else save(next);render();notify('Дані відновлено.')}catch(er){notify(er.message)}finally{e.target.value=''}
 }
});

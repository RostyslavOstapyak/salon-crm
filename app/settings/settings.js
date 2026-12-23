'use strict';
// Налаштування, резервна копія, очищення.
let settingsTab='salon';
function hoursTable(){
 const time=(name,value,label)=>input(name,'time',value,'aria-label="'+label+'"');
 return '<table class="hours-table"><thead><tr><th>День</th><th>Працює</th><th>З</th><th>До</th></tr></thead><tbody>'+C.DAYS.map((d,i)=>{const r=S.hours[i];return '<tr><th scope="row">'+d+'</th><td><label class="works"><input type="checkbox" name="on'+i+'" aria-label="'+d+': працює" '+(r?'checked':'')+'></label></td><td>'+time('from'+i,C.time(r?.from??540),d+': з')+'</td><td>'+time('to'+i,C.time(r?.to??1080),d+': до')+'</td></tr>'}).join('')+'</tbody></table>';
}
// Один рядок для всіх робочих днів; таблиця по днях лишається для винятків і саме вона зберігається.
function hoursForm(){
 const work=S.hours.filter(Boolean),same=work.every(r=>r.from===work[0].from&&r.to===work[0].to),v=k=>same&&work.length?C.time(work[0][k]):'';
 return '<fieldset class="same-hours"><legend>Однакові години для всіх днів</legend><div class="same-row">'+field('Від',input('sameFrom','time',v('from')))+field('До',input('sameTo','time',v('to')))+b('Скопіювати з понеділка','copy-monday')+'</div><p class="sub">Заповнює всі робочі дні; вихідні лишаються вихідними.</p></fieldset><details class="day-hours"'+(same?'':' open')+'><summary>Дні тижня та винятки</summary>'+hoursTable()+'</details>';
}
function fillHours(f,from,to){S.hours.forEach((_,i)=>{if(!f.elements['on'+i].checked)return;if(from)f.elements['from'+i].value=from;if(to)f.elements['to'+i].value=to})}
const defKinds=[['clientTags','tag','Теги','Новий тег',30],['clientFields','field','Власні поля','Назва нового поля',10]];
function clientDefs(){
 return panel('<h2>Картка клієнта</h2><p class="sub">Ім’я й телефон є завжди. Теги та власні поля заповнюють у картці клієнта; за тегами можна фільтрувати список.</p><form data-form="client-defs">'+defKinds.map(([key,k,title,add])=>'<fieldset><legend>'+title+'</legend>'+(S[key]||[]).map(d=>'<div class="def-row">'+input(k+'-'+d.id,'text',d.name,'maxlength="40" aria-label="'+title+': назва"')+'<label class="works"><input type="checkbox" name="del-'+k+'-'+esc(d.id)+'"> Видалити</label></div>').join('')+'<div class="def-row">'+input('new-'+k,'text','','maxlength="40" placeholder="'+add+'" aria-label="'+add+'"')+'</div></fieldset>').join('')+saveButton()+'</form>');
}
const cardDefKinds={staffFields:['Картка співробітника','staff'],serviceFields:['Картка послуги','services']};
function cardDefs(){
 return Object.entries(cardDefKinds).map(([key,[title]])=>panel('<h2>'+title+': власні поля</h2><p class="sub">Додаткові поля, які заповнюють у картці. До 10.</p><form data-form="card-defs" data-id="'+key+'">'+(S[key]||[]).map(d=>'<div class="def-row">'+input('field-'+d.id,'text',d.name,'maxlength="40" aria-label="'+title+': назва поля"')+b('Видалити','drop-field',key+'|'+d.id,'danger')+'</div>').join('')+'<div class="def-row">'+input('new-field','text','','maxlength="40" placeholder="Назва нового поля" aria-label="'+title+': назва нового поля"')+'</div>'+saveButton()+'</form>')).join('');
}
function noShowPanel(){
 return panel('<h2>Неявки</h2><p class="sub">Позначка «Неявок» біля клієнта стає червоною, коли неявок не менше порога.</p><form data-form="noshow-limit">'+field('Поріг',input('limit','number',C.noShowLimitOf(S),'min="1" max="100" step="1" required inputmode="numeric"'))+saveButton()+'</form>');
}
function cardPanel(){
 const on=C.cardFieldsOf(S);
 return panel('<h2>Картка запису в календарі</h2><p class="sub">Ім’я клієнта й майстра видно завжди. Телефон і ціну бачать лише ті, хто має до них доступ.</p><form data-form="card-fields"><div class="checklist">'+Object.entries(C.cardKeys).map(([k,t])=>'<label><input type="checkbox" name="cf" value="'+k+'" '+(on.includes(k)?'checked':'')+'> '+t+'</label>').join('')+'</div>'+saveButton()+'</form>');
}
// Контакт розробника: пошта, @нік або t.me/нік. Локальна версія бере константу, серверна — SALON_DEV_CONTACT.
const DEV_CONTACT='';
const devContact=()=>window.SalonServer?window.SalonServer.user.devContact||'':DEV_CONTACT;
function contactLink(to,text){
 const nick=to.match(/^(?:@|(?:https:\/\/)?t\.me\/)(\w+)$/);
 if(nick)return 'https://t.me/'+nick[1]+'?text='+encodeURIComponent(text);
 return 'mailto:'+encodeURIComponent(to).replace('%40','@')+'?subject='+encodeURIComponent('Підключення розсилок')+'&body='+encodeURIComponent(text);
}
function mailingRequest(){
 const to=devContact(),text='Салон: '+(S.salonName||'без назви')+'. Логін власника: '+(window.SalonServer?.user.name||'локальна версія')+'. Прошу підключити розсилки.',label='Подати запит на підключення';
 return panel('<h2>Розсилки клієнтам</h2><p class="sub">Розсилки в CRM поки не працюють. Для кожного салону ми підключаємо їх вручну за запитом. Кнопка відкриє лист чи чат із готовим текстом; нічого не надсилається само.</p><div class="actions">'+(to?'<a class="btn primary" data-act="msg-request" target="_blank" rel="noopener" href="'+esc(contactLink(to,text))+'">'+label+'</a>':b(label,'msg-request','','primary'))+'</div><p id="msg-state" role="status"></p>');
}
const tgEvents=[['create','Новий запис'],['move','Перенесення запису'],['cancel','Скасування запису'],['schedule','Зміни графіка й разові зміни'],['request','Заявка з сайту']];
function telegramPanel(){
 return panel('<h2>Сповіщення в Telegram</h2><p class="sub">Бот пише в чат чи канал команди, коли в календарі щось змінюється. У повідомленнях лише ім’я клієнта, послуга, час і майстер. Працівник може отримувати свої сповіщення особисто: id чату додається в його картці в «Команді».</p><div id="tg" class="stack"><label class="works"><input type="checkbox" name="enabled"> Сповіщення увімкнено</label>'+field('Токен бота',input('token','password','','autocomplete="off" maxlength="80" placeholder="від @BotFather"')+'<span class="sub" id="tg-token"></span>')+field('Чат або канал',input('chat','text','','maxlength="40" placeholder="-1001234567890 або @канал"')+'<span class="sub">Додайте бота в чат (для каналу — адміністратором). Id чату можна дізнатися в @userinfobot або @RawDataBot.</span>')+'<fieldset><legend>Які події надсилати</legend><div class="checklist">'+tgEvents.map(([k,t])=>'<label><input type="checkbox" name="ev-'+k+'"> '+t+'</label>').join('')+'</div></fieldset><p class="sub">Щоб працівник отримував особисті повідомлення, він має відкрити бота й натиснути «Start», інакше Telegram не дозволить боту писати йому.</p><div class="error" role="alert"></div><div class="actions">'+b('Зберегти','tg-save','','primary')+b('Надіслати тестове повідомлення','tg-test')+b('Видалити токен','tg-clear','','danger')+'</div></div>');
}
function monitorPanel(){
 return panel('<h2>Стан сервера</h2><p class="sub">Коли база стає завеликою чи сервер відповідає повільно, бот (токен вище) пише власнику, не частіше разу на добу. Сервер приймає базу до 64 МБ.</p><div id="mon" class="stack"><p id="mon-now" role="status"></p>'+field('Чат власника',input('chat','text','','maxlength="40" placeholder="ваш id з @userinfobot"')+'<span class="sub">Ваш особистий чат, а не чат команди. Спершу напишіть боту «Start».</span>')+'<div class="form-grid">'+field('Поріг розміру, МБ',input('limitMB','number','','min="0.01" max="1000" step="any"'))+field('Поріг відповіді, мс',input('limitMs','number','','min="1" max="60000" step="any"'))+'</div><label class="works"><input type="checkbox" name="actions"> Писати мені про важливі дії команди</label><p class="sub">Скасування й видалення записів, клієнтів і сертифікатів, зміни графіка та прав. Кілька дій за 5 хвилин приходять одним повідомленням.</p><div class="error" role="alert"></div><div class="actions">'+b('Зберегти','mon-save','','primary')+'</div></div>');
}
function showMonitor(box,m){
 for(const k of ['chat','limitMB','limitMs'])box.querySelector('[name='+k+']').value=m[k];
 box.querySelector('[name=actions]').checked=m.actions;
 box.querySelector('#mon-now').textContent='База: '+(m.size/1048576).toFixed(2)+' МБ'+(m.over.size?' (понад поріг)':'')+' · записів: '+m.bookings+' · клієнтів: '+m.clients+' · відповідь: '+(m.samples?m.avgMs+' мс':'ще не заміряно')+(m.over.slow?' (повільно)':'')+(m.chat&&!m.hasToken?' · без токена бота повідомлення не надсилаються':'');
}
async function mountMonitor(){
 const box=document.querySelector('#mon');if(!box)return;
 try{showMonitor(box,await window.SalonServer.api('/api/monitor'))}catch(e){box.querySelector('.error').textContent=e.message}
}
async function mountTelegram(){
 const box=document.querySelector('#tg');if(!box||!window.SalonServer?.api)return;
 mountMonitor();
 try{const c=await window.SalonServer.api('/api/telegram');
  box.querySelector('[name=enabled]').checked=c.enabled;box.querySelector('[name=chat]').value=c.chat;
  for(const [k] of tgEvents)box.querySelector('[name=ev-'+k+']').checked=c.events[k];
  box.querySelector('#tg-token').textContent=c.hasToken?'Токен збережено. Щоб замінити, введіть новий.':'Токен не збережено.';
 }catch(e){box.querySelector('.error').textContent=e.message}
}
async function tgSave(clear){
 const box=document.querySelector('#tg'),val=n=>box.querySelector('[name='+n+']');
 await window.SalonServer.api('/api/telegram','PUT',{enabled:val('enabled').checked,token:val('token').value,clearToken:clear,chat:val('chat').value,events:Object.fromEntries(tgEvents.map(([k])=>[k,val('ev-'+k).checked]))});
 val('token').value='';await mountTelegram();
}
function settings(){
 const server=window.SalonServer;
 if(!isOwner())return head('Налаштування','Власні поля карток співробітників і послуг.')+cardDefs();
 const named=panel('<h2>Назва салону</h2><p class="sub">Показується на друкованих сертифікатах.</p><form data-form="salon-name">'+field('Назва',input('name','text',S.salonName||'','maxlength="80"'))+saveButton()+'</form>');
 const certTerm=isOwner()?panel('<h2>Сертифікати</h2><p class="sub">Строк дії нового сертифіката. Дату конкретного можна змінити під час створення.</p><form data-form="cert-months">'+field('Місяців',input('months','number',C.certMonthsOf(S),'min="1" max="120" step="1" required inputmode="numeric"'))+saveButton()+'</form>'):'';
 const hours=panel('<h2>Години салону</h2><p class="sub">Обмежують запис, навіть якщо зміна майстра довша. На зарплати зміна впливає з сьогодні.</p><form data-form="hours">'+hoursForm()+saveButton()+'</form>');
 const sh=C.shiftOf(S),perWeek=sh.days.filter(Boolean).length*C.shiftMinutes(sh);
 const shiftPanel=panel('<h2>Стандартна робоча зміна</h2><p class="sub">Графік нових співробітників і норма в «Економіці»: '+hoursText(perWeek)+' на тиждень.</p><form data-form="shift"><fieldset><legend>Робочі дні</legend><div class="checklist">'+C.DAYS.map((d,i)=>'<label><input type="checkbox" name="day" value="'+i+'" '+(sh.days[i]?'checked':'')+'> '+d+'</label>').join('')+'</div></fieldset><div class="form-grid">'+field('Початок',input('from','time',C.time(sh.from),'required'))+field('Кінець',input('to','time',C.time(sh.to),'required'))+field('Перерва з',input('pauseFrom','time',sh.pause?C.time(sh.pause.from):''))+field('Перерва до',input('pauseTo','time',sh.pause?C.time(sh.pause.to):''))+'</div>'+saveButton()+'</form>');
 const backup=panel('<h2>Резервна копія</h2><p class="sub">'+(server?'Сервер автоматично зберігає попередні версії. ':'Зміни зберігаються в цьому браузері, без сервера. ')+'Експорт дає змогу перенести або відновити дані. Файл може містити телефони клієнтів.</p><div class="actions">'+b('Експорт JSON','export','','primary')+'<label class="btn" for="restore">Відновити JSON</label><input id="restore" type="file" accept=".json,application/json" hidden></div>');
 const danger=panel('<h2>'+(S.demo?'Почати з чистої бази':'Очистити робочу базу')+'</h2><p class="sub">Це видалить графіки, клієнтів, візити й послуги. За потреби спочатку зробіть експорт.</p>'+b('Очистити базу','reset','','danger'),'danger-zone');
 const tabs=[['salon','Салон',named+(server?onlinePanel():'')+certTerm+(isOwner()?recurringPanel()+supplyPanel():'')+hours+shiftPanel+cardPanel()],['clients','Клієнти',clientDefs()+noShowPanel()+(isOwner()?mailingRequest():'')],['cards','Картки',cardDefs()],...(server?[['team','Команда й доступ',server.teamHTML()]]:[]),...(server&&isOwner()?[['notify','Сповіщення',telegramPanel()+monitorPanel()]]:[]),['data','Дані',backup+(isOwner()?importPanel():'')+danger]];
 return head('Налаштування','Салон, '+(server?'команда й доступ, ':'')+'дані.')+'<div class="settings-tabs" role="group" aria-label="Підрозділи налаштувань">'+tabs.map(([id,title])=>'<button type="button" class="btn" data-act="settings-tab" data-id="'+id+'" aria-pressed="'+(id===settingsTab)+'">'+title+'</button>').join('')+'</div>'+tabs.map(([id,,body])=>'<div class="settings-pane" data-pane="'+id+'"'+(id===settingsTab?'':' hidden')+'>'+body+'</div>').join('');
}
function onlinePanel(){
 const o=C.onlineOf(S),link=location.origin+'/book',number=(name,value,min,max)=>input(name,'number',value,'min="'+min+'" max="'+max+'" step="1" required inputmode="numeric"');
 return panel('<h2>Онлайн-запис</h2><p class="sub">Сторінка, де клієнт сам записується або лишає заявку. Заявки з’являються в «Справах».</p>'+(o.on?'<p><a href="/book" target="_blank" rel="noopener">'+esc(link)+'</a> '+b('Скопіювати','copy-book',link,'tiny')+'</p>':'')+'<p class="sub">Посилання працює там, де доступна сама CRM. Клієнтам поза цим комп’ютером потрібні доступ до сервера й HTTPS.</p><form data-form="online"><label class="works"><input type="checkbox" name="on"'+(o.on?' checked':'')+'> Приймати записи з сайту</label><div class="form-grid">'+field('Телефон салону (необов’язково)',input('phone','tel',o.phone,'maxlength="40"'))+field('Адреса (необов’язково)',input('address','text',o.address,'maxlength="160"'))+field('Записуватися наперед, днів',number('days',o.days,1,90))+field('Не пізніше ніж за, годин',number('lead',o.lead,0,72))+'</div><label class="works"><input type="checkbox" name="prices"'+(o.prices?' checked':'')+'> Показувати ціни</label><p class="sub">Окрему послугу можна прибрати з сайту в її картці. Майстрів, прихованих із календаря, на сайті немає.</p>'+saveButton()+'</form>');
}
forms['online']=(fd,next)=>{
 const days=Number(fd.get('days')),lead=Number(fd.get('lead'));
 if(!Number.isInteger(days)||days<1||days>90)throw Error('Днів наперед: від 1 до 90.');
 if(!Number.isInteger(lead)||lead<0||lead>72)throw Error('Годин до візиту: від 0 до 72.');
 next.online={on:fd.has('on'),days,lead,prices:fd.has('prices'),phone:String(fd.get('phone')).trim(),address:String(fd.get('address')).trim()};
};
function recurringPanel(){
 return panel('<h2>Повторювані записи</h2><p class="sub">Для клієнтів, які ходять за розкладом: під час створення запису можна одразу зробити серію, наприклад щотижня. Якщо час уже зайнятий чи неробочий, запис усе одно створиться й буде позначений як неузгоджений.</p><form data-form="recurring"><label class="works"><input type="checkbox" name="on" '+(S.recurring?'checked':'')+'> Увімкнено</label>'+saveButton()+'</form>');
}
forms['recurring']=(fd,next)=>{if(!isOwner())throw Error('Недостатньо прав.');if(fd.get('on'))next.recurring=true;else delete next.recurring};
function supplyPanel(){
 return panel('<h2>Витратники: приблизний розхід</h2><p class="sub">Необов’язково. Ви вказуєте, на скільки візитів приблизно вистачає витратника, і яка послуга його використовує. CRM рахує завершені візити й нагадує перевірити наявність. Це орієнтир, а не точний облік.</p><form data-form="supply-settings"><label class="works"><input type="checkbox" name="on"'+(S.supplyTracking?' checked':'')+'> Рахувати приблизний розхід</label>'+field('Нагадувати, коли використано, %',input('threshold','number',C.supplyThresholdOf(S),'min="1" max="100" step="1" required inputmode="numeric"'))+saveButton()+'</form>');
}
forms['supply-settings']=(fd,next)=>{const n=Number(fd.get('threshold'));if(!Number.isInteger(n)||n<1||n>100)throw Error('Поріг: ціле число від 1 до 100.');next.supplyTracking=fd.has('on');next.supplyThreshold=n};
forms['cert-months']=(fd,next)=>{const n=Number(fd.get('months'));if(!Number.isInteger(n)||n<1||n>120)throw Error('Строк: ціле число місяців від 1 до 120.');next.certMonths=n};
forms['salon-name']=(fd,next)=>{const n=String(fd.get('name')).trim();if(n)next.salonName=n;else delete next.salonName};
forms['hours']=(fd,next,id)=>{const was={...next};next.hours=C.DAYS.map((_,i)=>getRange(fd,i,false));Object.assign(next,C.keepSchedule(was,next,'hours',today()))};
forms['noshow-limit']=(fd,next)=>{const n=Number(fd.get('limit'));if(!Number.isInteger(n)||n<1||n>100)throw Error('Поріг: ціле число від 1 до 100.');next.noShowLimit=n};
forms['card-fields']=(fd,next)=>{next.cardFields=Object.keys(C.cardKeys).filter(k=>fd.getAll('cf').includes(k))};
forms['shift']=(fd,next,id)=>{const days=C.DAYS.map((_,i)=>fd.getAll('day').includes(String(i))),from=C.min(fd.get('from')),to=C.min(fd.get('to')),pf=fd.get('pauseFrom'),pt=fd.get('pauseTo'),pause=pf||pt?{from:C.min(pf),to:C.min(pt)}:null;if(!days.some(Boolean)||!C.shiftOK(C.row(from,to,pause)))throw Error('Вкажіть робочі дні, початок раніше кінця й перерву всередині зміни.');next.shift={days,from,to,pause}};
forms['card-defs']=(fd,next,key)=>{
 if(!can('fieldEdit')||!Object.hasOwn(cardDefKinds,key))throw Error('Недостатньо прав.');
 const list=(next[key]||[]).map(d=>({id:d.id,name:String(fd.get('field-'+d.id)??d.name).trim()})),added=String(fd.get('new-field')||'').trim();if(added)list.push({id:C.id(),name:added});
 if(list.some(d=>!d.name)||new Set(list.map(d=>d.name.toLowerCase())).size!==list.length)throw Error('Назви полів мають бути заповнені й різні.');
 if(list.length>10)throw Error('Не більше 10 полів.');next[key]=list;
};
forms['client-defs']=(fd,next)=>{
 let removed=false;
 for(const [key,k,title,,max] of defKinds){
  const list=(next[key]||[]).filter(d=>{const drop=fd.has('del-'+k+'-'+d.id);removed||=drop;return !drop}).map(d=>({id:d.id,name:String(fd.get(k+'-'+d.id)??d.name).trim()}));
  const added=String(fd.get('new-'+k)||'').trim();if(added)list.push({id:C.id(),name:added});
  if(list.some(d=>!d.name)||new Set(list.map(d=>d.name.toLowerCase())).size!==list.length)throw Error(title+': назви мають бути заповнені й різні.');
  if(list.length>max)throw Error(title+': не більше '+max+'.');
  next[key]=list;
 }
 if(removed&&!confirm('Видалені теги й поля зникнуть з усіх карток клієнтів. Продовжити?'))throw Error('Нічого не змінено.');
 const tags=new Set(next.clientTags.map(d=>d.id)),fields=new Set(next.clientFields.map(d=>d.id));
 for(const c of next.clients){if(c.tags)c.tags=c.tags.filter(t=>tags.has(t));if(c.fields)c.fields=Object.fromEntries(Object.entries(c.fields).filter(([k])=>fields.has(k)))}
};
Object.assign(actions,{
 'copy-book':async v=>{try{await navigator.clipboard.writeText(v);notify('Посилання скопійовано.')}catch{notify('Не вдалося скопіювати: виділіть посилання вручну.')}},
 'drop-field':v=>{const [key,id]=v.split('|'),def=find(S[key]||[],id),n=S[cardDefKinds[key][1]].filter(x=>x.fields?.[id]).length;openDialog('Видалити поле?','<p>Поле «'+esc(def.name)+'»: заповнених значень '+n+'. Вони зникнуть з усіх карток.</p><div class="form-actions">'+b('Скасувати','close')+b('Продовжити (видалити записи)','drop-field-confirm',v,'danger')+'</div>')},
 'drop-field-confirm':async v=>{const [key,id]=v.split('|'),n=clone(S);n[key]=n[key].filter(d=>d.id!==id);const next=C.pruneFields(n);if(window.SalonServer)await saveServer(next);else save(next);dlg.close();render();notify('Поле видалено.')},
 'tg-save':async()=>{await tgSave(false);notify('Налаштування сповіщень збережено.')},
 'tg-clear':async()=>{await tgSave(true);notify('Токен видалено.')},
 'tg-test':async()=>{await tgSave(false);await window.SalonServer.api('/api/telegram/test','POST');notify('Тестове повідомлення надіслано.')},
 'mon-save':async()=>{const box=document.querySelector('#mon'),er=box.querySelector('.error'),val=n=>box.querySelector('[name='+n+']').value;er.textContent='';
  try{showMonitor(box,await window.SalonServer.api('/api/monitor','PUT',{chat:val('chat'),limitMB:val('limitMB'),limitMs:val('limitMs'),actions:box.querySelector('[name=actions]').checked}));notify('Налаштування стеження збережено.')}catch(e){er.textContent=e.message}},
 'copy-monday':(_,btn)=>{const f=btn.closest('form'),from=f.elements.from0.value,to=f.elements.to0.value;if(!f.elements.on0.checked)throw Error('Понеділок вихідний: копіювати нема чого.');f.elements.sameFrom.value=from;f.elements.sameTo.value=to;fillHours(f,from,to);notify('Скопійовано. Натисніть «Зберегти».')},
 'msg-request':()=>{const s=$('#msg-state');if(!devContact()){s.textContent='Контакт розробника ще не налаштовано.';return}s.textContent='Запит відкрито, ми зв’яжемося.'},
 'settings-tab':(id,btn)=>{settingsTab=id;for(const x of btn.parentElement.children)x.setAttribute('aria-pressed',x===btn);for(const x of app.querySelectorAll('[data-pane]'))x.hidden=x.dataset.pane!==id},
 'export':()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(S,null,2)],{type:'application/json'}));const l=document.createElement('a');l.href=u;l.download='salon-crm-'+today()+'.json';l.click();setTimeout(()=>URL.revokeObjectURL(u),1000)},
 'reset':()=>openDialog('Очистити базу?','<p>Всі локальні записи буде видалено. Резервна копія дозволить їх відновити.</p><div class="form-actions">'+b('Назад','close')+b('Так, очистити','reset-confirm','','danger')+'</div>'),
 'server-demo':async ()=>{if(window.SalonServer&&S.staff.length===0){await saveServer(C.sample());location.hash='calendar';render();notify('Завантажено вигадані дані.')}},
 'reset-confirm':async ()=>{if(window.SalonServer)await saveServer(C.empty());else save(C.empty());dlg.close();location.hash='calendar';render();notify('Базу очищено.')}
});
document.addEventListener('input',e=>{if(e.target.name==='sameFrom'||e.target.name==='sameTo'){const x=e.target.form.elements;fillHours(e.target.form,x.sameFrom.value,x.sameTo.value)}});
document.addEventListener('change',async e=>{
 if(e.target.id==='restore'&&e.target.files[0]){
  try{const file=e.target.files[0];if(file.size>128e6)throw Error('Файл завеликий.');const next=JSON.parse(await file.text());if(!C.valid(next))throw Error('Це не резервна копія Salon CRM або файл пошкоджено.');if(!confirm('Замінити поточну базу цією копією?'))return;C.tidy(next);if(window.SalonServer){window.SalonServer.restoring=true;await saveServer(next)}else save(next);render();notify('Дані відновлено.')}catch(er){notify(er.message)}finally{e.target.value=''}
 }
});

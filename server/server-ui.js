'use strict';
(async()=>{
const app=document.querySelector('#app'),sidebar=document.querySelector('.sidebar'),toast=document.querySelector('#toast');
const E=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
async function api(url,method='GET',body){
 const opt={method,credentials:'same-origin',cache:'no-store'};
 if(method!=='GET'){opt.headers={'Content-Type':'application/json'};opt.body=JSON.stringify(body||{})}
 let r;try{r=await fetch(url,opt)}catch{net(false);throw Error('Немає зв’язку з сервером. Дані не змінено.')}
 const cached=r.headers.get('X-Salon-Cached');net(!cached,Number(cached));
 const j=await r.json();
 if(!r.ok){const e=Error(j.error||'Не вдалося виконати операцію.');e.status=r.status;throw e}
 return j;
}
// Stays on screen, so a lost connection is never silent. Hidden until signed in.
const link=document.createElement('div');link.id='net';link.setAttribute('role','status');link.hidden=true;document.body.append(link);
let signedIn=false;
function net(online,at){
 link.hidden=!signedIn;link.classList.toggle('off',!online);
 const text=online?'<span aria-hidden="true">✓</span><b>Збережено</b>':'<span aria-hidden="true">⚠</span><b>Немає зв’язку'+(at?' · дані на '+new Date(at).toLocaleTimeString('uk-UA',{hour:'2-digit',minute:'2-digit'}):'')+'</b>';
 if(link.innerHTML!==text)link.innerHTML=text;
}
function installHelp(){
 if(matchMedia('(display-mode: standalone)').matches||navigator.standalone)return '';
 return '<details class="full install"><summary>Додати на головний екран</summary><p class="sub"><strong>Android (Chrome):</strong> меню ⋮ → «Встановити застосунок» або «Додати на головний екран».</p><p class="sub"><strong>iPhone (Safari):</strong> кнопка «Поділитися» → «На початковий екран». Після цього увійдіть у застосунку ще раз.</p></details>';
}
// Service workers exist only over HTTPS and on localhost.
if('serviceWorker' in navigator){
 const had=navigator.serviceWorker.controller;
 navigator.serviceWorker.register('/sw.js').then(reg=>document.addEventListener('visibilitychange',()=>{if(!document.hidden)reg.update().catch(()=>{})})).catch(()=>{});
 // A new version took over: reload once, unless something is being typed.
 if(had)navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!document.querySelector('#dialog').open&&!document.activeElement?.matches('input,select,textarea'))location.reload()},{once:true});
}
const barColor=()=>document.querySelector('meta[name=theme-color]')?.setAttribute('content',document.documentElement.dataset.theme==='dark'?'#121a16':'#f3f4ef');
new MutationObserver(barColor).observe(document.documentElement,{attributeFilter:['data-theme']});barColor();
function input(title,name,type='text',more=''){return '<label class="field full">'+title+'<input name="'+name+'" type="'+type+'" required '+more+'></label>'}
const eventNames={'owner-created':'Створено власника','calendar-update':'Оновлено дані','password-changed':'Змінено свій пароль','team-account-created':'Створено акаунт','team-account-disabled':'Відключено акаунт','team-role-changed':'Змінено роль','roles-updated':'Змінено права ролей','team-password-reset':'Призначено новий пароль','team-sessions-closed':'Закрито всі входи акаунта','telegram-updated':'Змінено сповіщення Telegram','monitor-updated':'Змінено стеження за сервером'};
// Sections of the permission matrix: title, then [permission, label].
const matrix=[['Записи',[['bookView','Перегляд'],['bookEdit','Редагування'],['bookCancel','Скасування'],['bookOwn','Лише свої']]],['Клієнти',[['clientView','Перегляд'],['clientEdit','Редагування'],['tagView','Бачити теги клієнтів']]],['Команда й графіки',[['teamView','Перегляд'],['teamEdit','Редагування']]],['Послуги',[['serviceView','Перегляд'],['serviceEdit','Редагування']]],['Картки співробітників і послуг',[['fieldEdit','Власні поля']]],['Економіка',[['economy','Повний доступ']]],['Розсилки',[['mailing','Створення й зміна']]],['Сертифікати',[['certView','Перегляд'],['certEdit','Редагування']]],['Витратники',[['supplyView','Перегляд'],['supplyEdit','Редагування']]]];
const roleTable=roles=>'<table class="matrix" style="--roles:'+roles.length+'"><thead><tr><th>Розділ</th>'+roles.map(r=>'<th><input data-name data-role="'+E(r.id)+'" aria-label="Назва ролі" maxlength="40" value="'+E(r.name)+'">'+(r.id==='admin'||r.id==='master'?'':'<button type="button" class="btn tiny danger" data-remove data-role="'+E(r.id)+'">Видалити</button>')+'</th>').join('')+'</tr></thead><tbody>'+matrix.map(([title,list])=>'<tr class="matrix-group"><th colspan="'+(roles.length+1)+'"><span>'+title+'</span></th></tr>'+list.map(([k,l])=>'<tr><th scope="row">'+l+'</th>'+roles.map(r=>'<td><label><input type="checkbox" data-role="'+E(r.id)+'" data-perm="'+k+'" aria-label="'+E(r.name)+': '+title+', '+l+'"'+(r.perms[k]?' checked':'')+'><span class="who" data-who="'+E(r.id)+'">'+E(r.name)+'</span></label></td>').join('')+'</tr>').join('')).join('')+'</tbody></table>';
const journalTypes={clients:'Клієнти',bookings:'Записи',schedule:'Графіки',staff:'Працівники',services:'Послуги',expenses:'Витрати',mailings:'Розсилки',certificates:'Сертифікати',supplies:'Витратники',accounts:'Акаунти'};
// Important actions the owner has not opened yet: a counter by «Налаштування».
let unread=0;
function showUnread(n=unread){
 unread=n;const text=n>99?'99+':String(n);
 for(const host of document.querySelectorAll('[data-nav=settings],#journal')){
  let mark=host.querySelector('.unread');
  if(!n){mark?.remove();continue}
  if(!mark){mark=document.createElement('b');mark.className='unread';host.append(mark)}
  if(mark.textContent!==text){mark.textContent=text;mark.title='Непрочитані важливі дії: '+n}
 }
}
async function journalDialog(){
 let audit,seen;try{({audit,seen}=await api('/api/audit'))}catch(e){toast.textContent=e.message;return}
 showUnread(0);
 const who=a=>a.who||a.by,people=[...new Set(audit.map(who))].sort((a,b)=>a.localeCompare(b,'uk'));
 openDialog('Журнал дій','<div class="form-grid"><label class="field">Хто<select id="journal-who">'+opt('','Усі','')+people.map(n=>opt(n,n,'')).join('')+'</select></label><label class="field">Тип дії<select id="journal-type">'+opt('','Усі','')+Object.entries(journalTypes).map(([k,v])=>opt(k,v,'')).join('')+'</select></label></div><div id="journal-list"></div>');
 const person=document.querySelector('#journal-who'),select=document.querySelector('#journal-type'),list=document.querySelector('#journal-list');
 const show=()=>{const type=select.value;list.innerHTML=audit.map(a=>{
  const items=(a.items||[]).filter(i=>!type||i.type===type);
  if(type&&!items.length||person.value&&who(a)!==person.value)return '';
  const lines=items.length?items:[{text:eventNames[a.event]||a.event}];
  return '<div class="entry"><div class="entry-data"><p class="sub"><strong>'+E(who(a))+'</strong> · '+E(new Date(a.at).toLocaleString('uk-UA',{dateStyle:'short',timeStyle:'short'}))+(a.at>seen&&lines.some(i=>i.important)?' · нове':'')+'</p>'+lines.map(i=>'<div'+(i.important?' class="important"':'')+'>'+(i.important?'<span class="badge noshow">Важливе</span> ':'')+E(i.text)+'</div>').join('')+(a.more?'<p class="sub">і ще змін: '+a.more+'</p>':'')+'</div></div>'}).join('')||'<p class="sub">Записів немає.</p>'};
 person.onchange=select.onchange=show;show();
}
function login(setup){
 // Незавершений запис не лишається для наступного користувача пристрою.
 localStorage.removeItem('salon-crm-draft');
 sidebar.hidden=true;sidebar.style.display='none';document.querySelector('.layout').style.display='block';app.style.margin='auto';app.style.maxWidth='500px';app.style.paddingTop='min(15vh,120px)';
 app.innerHTML='<p class="eyebrow">Розклад · CRM для салону</p><h1>'+(setup?'Перший запуск':'Вхід для команди')+'</h1><section class="panel"><p class="sub">'+(setup?'Створіть власника. Код першого входу показано у вікні сервера і файлі server-data/setup-code.txt.':'Введіть свій робочий логін і пароль.')+'</p><form class="form-grid">'+
 (setup?input('Код першого входу','code','text','autocomplete="off" maxlength="36"'):'')+
 input('Логін','name','text','autocomplete="username" maxlength="32"')+
 input('Пароль','password','password','autocomplete="'+(setup?'new-password':'current-password')+'" maxlength="160" '+(setup?'minlength="12"':''))+
 (setup?'':'<label class="works full"><input type="checkbox" name="remember"> Запам’ятати мене на цьому пристрої (30 днів)</label>')+
 '<div class="error full" role="alert"></div><button class="btn primary full">'+(setup?'Створити акаунт власника':'Увійти')+'</button>'+installHelp()+'</form></section>';
 const f=app.querySelector('form');if(matchMedia('(pointer:fine)').matches&&innerWidth>640)f.querySelector('input').focus();f.addEventListener('submit',async ev=>{ev.preventDefault();const btn=f.querySelector('button'),er=f.querySelector('.error');btn.disabled=true;er.textContent='';
  try{await api(setup?'/api/setup':'/api/login','POST',{...Object.fromEntries(new FormData(f)),remember:Boolean(f.elements.remember?.checked)});location.reload()}catch(e){er.textContent=e.message;btn.disabled=false}});
}
try{
 const d=await api('/api/session');if(!d.user)return login(d.setup);
 signedIn=true;const initial=await api('/api/data');let rev=initial.rev;
 addEventListener('offline',()=>net(false));addEventListener('online',()=>api('/api/data').catch(()=>{}));
 const ctl={initial,api,user:d.user,account:null,pay(month){return api('/api/pay?month='+month)},async roles(){return (await api('/api/team')).roles},async save(data){
  const account=ctl.account||undefined,restore=ctl.restoring||undefined,imported=ctl.importing||undefined;ctl.account=ctl.restoring=ctl.importing=null;
  try{rev=(await api('/api/data','PUT',{rev,data,account,restore,import:imported})).rev}
  catch(e){if(e.status===401){location.reload();throw e}if(e.status===409){const latest=await api('/api/data');rev=latest.rev;if(typeof window.salonFresh==='function')window.salonFresh(latest.data)}throw e}
 },teamHTML(){
  return '<section class="panel" id="team"><h2>Акаунти</h2><p class="sub">Права визначає роль. Нового працівника з акаунтом додавайте в «Команді»; тут акаунт для наявної картки.</p><div id="team-list"></div><div class="error" role="alert"></div><div class="actions"><button type="button" class="btn primary" id="account-add">+ Акаунт</button><button type="button" class="btn" id="journal">Журнал дій</button></div></section><section class="panel" id="roles"><h2>Ролі та права</h2><p class="sub">Власник має повний доступ. «Лише свої»: тільки записи своєї картки.</p><div id="role-list" class="scroller"></div><div class="error" role="alert"></div><div class="actions"><button type="button" class="btn" id="role-add">+ Роль</button><button type="button" class="btn" id="role-save">Зберегти ролі</button></div></section>';
 },async mountTeam(){
 const pane=document.querySelector('#team');if(!pane||pane.dataset.mounted)return;pane.dataset.mounted='yes';
 const list=pane.querySelector('#team-list'),er=pane.querySelector('.error');
 let users=[],roles=[];
 const rolesPane=document.querySelector('#roles'),box=rolesPane.querySelector('#role-list'),roleError=rolesPane.querySelector('.error');
 const roleOptions=id=>roles.map(r=>opt(r.id,r.name,id)).join('');
 const drawRoles=()=>{box.innerHTML=roleTable(roles)};
 // Unsaved role edits pause the auto-refresh, which would redraw the table from the server.
 const dirty=on=>rolesPane.toggleAttribute('data-dirty',on);
 const card=x=>{const own=S.staff.filter(m=>!m.left);return own.length?'<label class="field">Картка працівника<select data-link="'+E(x.name)+'">'+opt('','Не вибрано','')+own.map(m=>opt(m.id,m.name+(m.login&&m.login!==x.name?' (акаунт '+m.login+')':''),own.find(v=>v.login===x.name)?.id||'')).join('')+'</select></label>':''};
 async function reload(){({users,roles}=await api('/api/team'));dirty(false);drawRoles();list.innerHTML=users.map(x=>'<div class="entry account"><div><strong>'+E(x.name)+'</strong><p class="sub">'+(x.role==='owner'?'Власник':(x.enabled?E(roles.find(r=>r.id===x.role)?.name||'Без ролі'):'Доступ відключений'))+'</p></div>'+(x.role!=='owner'&&x.enabled?'<label class="field">Роль<select data-user-role="'+E(x.name)+'">'+roleOptions(x.role)+'</select></label>':'')+(x.role!=='owner'&&x.enabled?card(x):'')+(x.role!=='owner'&&x.enabled?'<button type="button" class="btn tiny danger" data-disable="'+E(x.name)+'">Відключити</button><button type="button" class="btn tiny" data-password="'+E(x.name)+'">Новий пароль</button><button type="button" class="btn tiny" data-logout="'+E(x.name)+'">Вийти на всіх пристроях</button>':'')+'</div>').join('')}
 pane.querySelector('#account-add').onclick=()=>{
  openDialog('Новий акаунт','<form id="team-form" class="form-grid">'+input('Логін працівника','name','text','maxlength="32"')+input('Початковий пароль','password','password','minlength="12" maxlength="160" autocomplete="new-password"')+'<label class="field full">Роль<select name="role">'+roleOptions('admin')+'</select></label><div class="error full" role="alert"></div><button class="btn primary full">Додати обліковий запис</button></form>');
  const f=document.querySelector('#team-form'),formError=f.querySelector('.error'),btn=f.querySelector('button');
  f.addEventListener('submit',async e=>{e.preventDefault();formError.textContent='';btn.disabled=true;try{await api('/api/team','POST',Object.fromEntries(new FormData(f)));document.querySelector('#dialog').close();notify('Акаунт додано.');await reload()}catch(ex){formError.textContent=ex.message}finally{btn.disabled=false}});
 };
 list.addEventListener('change',async e=>{const r=e.target.closest('[data-user-role]');if(r){er.textContent='';try{await api('/api/team/role','POST',{name:r.dataset.userRole,role:r.value});notify('Роль змінено.')}catch(ex){er.textContent=ex.message}return reload()}const s=e.target.closest('[data-link]');if(!s)return;er.textContent='';const taken=S.staff.find(m=>m.id===s.value)?.login;if(taken&&taken!==s.dataset.link&&!confirm('Ця картка вже прив’язана до акаунта '+taken+'. Перенести її?'))return reload();const n=clone(S);for(const m of n.staff){if(m.login===s.dataset.link)delete m.login;if(m.id===s.value)m.login=s.dataset.link}try{await saveServer(n);notify('Зміни збережено.')}catch(ex){er.textContent=ex.message}await reload()});
 const resetDialog=name=>{
  openDialog('Новий пароль','<p class="sub">Акаунт: '+E(name)+'. Передайте пароль працівнику самі; старий перестане діяти, усі його входи закриються.</p><form id="reset-form" class="form-grid">'+input('Новий пароль, від 12 символів','password','text','minlength="12" maxlength="160" autocomplete="off"')+'<div class="error full" role="alert"></div><button class="btn primary full">Призначити пароль</button></form>');
  const f=document.querySelector('#reset-form'),formError=f.querySelector('.error'),btn=f.querySelector('button');
  f.addEventListener('submit',async e=>{e.preventDefault();formError.textContent='';btn.disabled=true;try{await api('/api/team/password','POST',{name,password:f.elements.password.value});document.querySelector('#dialog').close();notify('Пароль призначено.')}catch(ex){formError.textContent=ex.message}finally{btn.disabled=false}});
 };
 list.addEventListener('click',async e=>{const p=e.target.closest('[data-password]');if(p)return resetDialog(p.dataset.password);
  const out=e.target.closest('[data-logout]');if(out&&confirm('Закрити всі входи акаунта '+out.dataset.logout+'?')){er.textContent='';try{await api('/api/team/logout','POST',{name:out.dataset.logout});notify('Акаунт вийшов на всіх пристроях.')}catch(ex){er.textContent=ex.message}}});
 list.addEventListener('click',async e=>{const b=e.target.closest('[data-disable]');if(b&&confirm('Відключити доступ для '+b.dataset.disable+'?')){b.disabled=true;try{await api('/api/team/disable','POST',{name:b.dataset.disable});await reload()}catch(ex){er.textContent=ex.message;b.disabled=false}}});
 box.addEventListener('change',e=>{
  dirty(true);
  const id=e.target.dataset.role,r=roles.find(v=>v.id===id),k=e.target.dataset.perm;
  if(!k){r.name=e.target.value;for(const s of box.querySelectorAll('[data-who]'))if(s.dataset.who===id)s.textContent=r.name;return}
  r.perms[k]=e.target.checked;
  for(const [edit,view] of Object.entries(C.permNeeds)){if(k===edit&&r.perms[k])r.perms[view]=true;if(k===view&&!r.perms[k])r.perms[edit]=false}
  for(const i of box.querySelectorAll('[data-perm]'))if(i.dataset.role===id)i.checked=r.perms[i.dataset.perm];
 });
 box.addEventListener('click',e=>{
  const del=e.target.closest('[data-remove]');if(!del)return;const id=del.dataset.role,busy=users.filter(u=>u.enabled&&u.role===id);
  if(busy.length)return openDialog('Роль не можна видалити','<p>Спершу призначте іншу роль цим людям:</p><ul>'+busy.map(u=>'<li>'+E(S.staff.find(m=>m.login===u.name)?.name||u.name)+' ('+E(u.name)+')</li>').join('')+'</ul>');
  roles=roles.filter(r=>r.id!==id);dirty(true);drawRoles();roleError.textContent='Роль прибрано. Натисніть «Зберегти ролі».';
 });
 rolesPane.querySelector('#role-add').onclick=()=>{let n=1;while(roles.some(r=>r.name==='Нова роль '+n))n++;roles.push({id:C.id(),name:'Нова роль '+n,perms:Object.fromEntries(C.permKeys.map(k=>[k,false]))});dirty(true);drawRoles()};
 rolesPane.querySelector('#role-save').onclick=async()=>{roleError.textContent='';try{await api('/api/roles','PUT',{roles});notify('Ролі збережено.');await reload()}catch(ex){roleError.textContent=ex.message}};
 pane.querySelector('#journal').onclick=journalDialog;showUnread();
 try{await reload()}catch(ex){er.textContent=ex.message}
 }};
 window.SalonServer=ctl;
 function passwordDialog(){
  openDialog('Мій пароль','<p class="sub">Логін: '+E(d.user.name)+'. Після зміни інші пристрої з цим логіном вийдуть із CRM.</p><form id="password-form" class="form-grid">'+input('Поточний пароль','current','password','maxlength="160" autocomplete="current-password"')+input('Новий пароль, від 12 символів','password','password','minlength="12" maxlength="160" autocomplete="new-password"')+input('Новий пароль ще раз','repeat','password','maxlength="160" autocomplete="new-password"')+'<div class="error full" role="alert"></div><button class="btn primary full">Змінити пароль</button><button type="button" class="btn full" id="logout-all">Вийти на всіх пристроях</button>'+installHelp()+'</form>');
  const f=document.querySelector('#password-form'),er=f.querySelector('.error'),btn=f.querySelector('button');
  f.querySelector('#logout-all').onclick=async()=>{if(!confirm('Вийти з CRM на всіх пристроях, і на цьому теж?'))return;try{await api('/api/logout-all','POST');location.reload()}catch(ex){er.textContent=ex.message}};
  f.addEventListener('submit',async e=>{e.preventDefault();const {current,password,repeat}=Object.fromEntries(new FormData(f));er.textContent='';
   if(password!==repeat){er.textContent='Нові паролі не збігаються.';return}
   btn.disabled=true;try{await api('/api/password','POST',{current,password});document.querySelector('#dialog').close();notify('Пароль змінено.')}catch(ex){if(ex.status===401)return location.reload();er.textContent=ex.message}finally{btn.disabled=false}});
 }
 showUnread(initial.unread||0);
 const meta=sidebar.querySelector('.local');meta.innerHTML='<span class="chip" title="Поточний користувач">● '+E(d.user.name)+'</span><div class="account-actions"><button type="button" id="my-password" class="btn tiny" title="Змінити мій пароль">Пароль</button><button type="button" id="server-logout" class="btn tiny">Вийти</button></div>';
 sidebar.querySelector('#my-password').onclick=passwordDialog;
 sidebar.querySelector('#server-logout').onclick=async()=>{try{await api('/api/logout','POST');location.reload()}catch(e){toast.textContent=e.message}};
 if(d.user.role!=='owner')for(const [k,p] of [['calendar','bookView'],['clients','clientView'],['staff','teamView'],['services','serviceView'],['economy','economy'],['certificates','certView'],['supplies','supplyView'],['settings','fieldEdit']])if(!d.user.perms[p])sidebar.querySelector('[data-nav='+k+']').remove();
 for(const tag of document.querySelectorAll('script[data-src]')){const script=document.createElement('script');script.src=tag.dataset.src;script.async=false;document.body.append(script)}
 setInterval(async()=>{if(document.hidden||document.querySelector('#dialog').open||document.querySelector('#roles[data-dirty]')||document.activeElement?.matches('input,select,textarea'))return;
  try{const updated=await api('/api/data');if(JSON.stringify(updated.user)!==JSON.stringify(d.user))return location.reload();showUnread(updated.unread||0);if(updated.rev>rev&&window.salonRefresh){rev=updated.rev;window.salonRefresh(updated.data)}}catch(e){if(e.status===401)location.reload()}
 },10000);
}catch(e){app.innerHTML='<section class="panel"><h1>Не вдалося відкрити CRM</h1><p>'+E(e.message)+'</p><a href="/">Спробувати ще раз</a></section>'}
})();

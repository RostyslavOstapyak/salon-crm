'use strict';
(async()=>{
const app=document.querySelector('#app'),sidebar=document.querySelector('.sidebar'),toast=document.querySelector('#toast');
const E=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
async function api(url,method='GET',body){
 const opt={method,credentials:'same-origin',cache:'no-store'};
 if(method!=='GET'){opt.headers={'Content-Type':'application/json'};opt.body=JSON.stringify(body||{})}
 let r;try{r=await fetch(url,opt)}catch{throw Error('Сервер недоступний. Дані не змінено.')}
 const j=await r.json();
 if(!r.ok){const e=Error(j.error||'Не вдалося виконати операцію.');e.status=r.status;throw e}
 return j;
}
function input(title,name,type='text',more=''){return '<label class="field full">'+title+'<input name="'+name+'" type="'+type+'" required '+more+'></label>'}
const eventNames={'owner-created':'Створено власника','calendar-update':'Оновлено дані','password-changed':'Змінено свій пароль','team-account-created':'Створено акаунт','team-account-disabled':'Відключено акаунт'};
const journalTypes={clients:'Клієнти',bookings:'Записи',schedule:'Графіки',staff:'Працівники',services:'Послуги',expenses:'Витрати',accounts:'Акаунти'};
async function journalDialog(){
 let audit;try{({audit}=await api('/api/audit'))}catch(e){toast.textContent=e.message;return}
 openDialog('Журнал дій','<label class="field">Тип дії<select id="journal-type">'+opt('','Усі','')+Object.entries(journalTypes).map(([k,v])=>opt(k,v,'')).join('')+'</select></label><div id="journal-list"></div>');
 const select=document.querySelector('#journal-type'),list=document.querySelector('#journal-list');
 const show=()=>{const type=select.value;list.innerHTML=audit.map(a=>{
  const items=(a.items||[]).filter(i=>!type||i.type===type);
  if(type&&!items.length)return '';
  const lines=items.length?items.map(i=>i.text):[eventNames[a.event]||a.event];
  return '<div class="entry"><div><p class="sub">'+E(new Date(a.at).toLocaleString('uk-UA'))+' · '+E(a.by)+'</p>'+lines.map(t=>'<div>'+E(t)+'</div>').join('')+(a.more?'<p class="sub">і ще змін: '+a.more+'</p>':'')+'</div></div>'}).join('')||'<p class="sub">Записів немає.</p>'};
 select.onchange=show;show();
}
function login(setup){
 sidebar.hidden=true;sidebar.style.display='none';document.querySelector('.layout').style.display='block';app.style.margin='auto';app.style.maxWidth='500px';app.style.paddingTop='min(15vh,120px)';
 app.innerHTML='<p class="eyebrow">Розклад · CRM для салону</p><h1>'+(setup?'Перший запуск':'Вхід для команди')+'</h1><section class="panel"><p class="sub">'+(setup?'Створіть власника. Код першого входу показано у вікні сервера і файлі server-data/setup-code.txt.':'Введіть свій робочий логін і пароль.')+'</p><form class="form-grid">'+
 (setup?input('Код першого входу','code','text','autocomplete="off" maxlength="36"'):'')+
 input('Логін','name','text','autocomplete="username" maxlength="32"')+
 input('Пароль','password','password','autocomplete="'+(setup?'new-password':'current-password')+'" maxlength="160" '+(setup?'minlength="12"':''))+
 '<div class="error full" role="alert"></div><button class="btn primary full">'+(setup?'Створити акаунт власника':'Увійти')+'</button></form></section>';
 const f=app.querySelector('form');f.addEventListener('submit',async ev=>{ev.preventDefault();const btn=f.querySelector('button'),er=f.querySelector('.error');btn.disabled=true;er.textContent='';
  try{await api(setup?'/api/setup':'/api/login','POST',Object.fromEntries(new FormData(f)));location.reload()}catch(e){er.textContent=e.message;btn.disabled=false}});
}
try{
 const d=await api('/api/session');if(!d.user)return login(d.setup);
 const initial=await api('/api/data');let rev=initial.rev;
 const ctl={initial,user:d.user,async save(data){
  try{rev=(await api('/api/data','PUT',{rev,data})).rev}
  catch(e){if(e.status===401){location.reload();throw e}if(e.status===409){const latest=await api('/api/data');rev=latest.rev;if(typeof window.salonFresh==='function')window.salonFresh(latest.data)}throw e}
 },teamHTML(){
  return '<section class="panel" id="team"><h2>Облікові записи для входу</h2><p class="sub">Адміністратор бачить календар і клієнтів. «Команда», послуги, економіка й налаштування лишаються за власником. Щоб пов’язати обліковий запис із працівником, виберіть тут його картку з посадою «Адміністратор» (картки додаються в розділі «Команда»).</p><div id="team-list"></div><form id="team-form" class="form-grid">'+input('Логін працівника','name','text','maxlength="32"')+input('Початковий пароль','password','password','minlength="12" maxlength="160" autocomplete="new-password"')+'<div class="error full" role="alert"></div><button class="btn primary full">Додати обліковий запис</button></form><button type="button" class="btn" id="journal">Журнал дій</button></section>';
 },async mountTeam(){
 const pane=document.querySelector('#team');if(!pane||pane.dataset.mounted)return;pane.dataset.mounted='yes';
 const list=pane.querySelector('#team-list'),f=pane.querySelector('#team-form'),er=f.querySelector('.error'),btn=f.querySelector('button');
 const card=x=>{const own=S.staff.filter(m=>m.role==='admin');return own.length?'<label class="field">Картка працівника<select data-link="'+E(x.name)+'">'+opt('','Не вибрано','')+own.map(m=>opt(m.id,m.name,own.find(v=>v.login===x.name)?.id||'')).join('')+'</select></label>':''};
 async function reload(){const {users}=await api('/api/team');list.innerHTML=users.map(x=>'<div class="entry"><div><strong>'+E(x.name)+'</strong><p class="sub">'+(x.role==='owner'?'Власник':(x.enabled?C.roles.admin:'Доступ відключений'))+'</p></div>'+(x.role!=='owner'&&x.enabled?card(x):'')+(x.role==='reception'&&x.enabled?'<button type="button" class="btn tiny danger" data-disable="'+E(x.name)+'">Відключити</button>':'')+'</div>').join('')}
 f.addEventListener('submit',async e=>{e.preventDefault();er.textContent='';btn.disabled=true;try{await api('/api/team','POST',Object.fromEntries(new FormData(f)));f.reset();await reload()}catch(ex){er.textContent=ex.message}finally{btn.disabled=false}});
 list.addEventListener('change',async e=>{const s=e.target.closest('[data-link]');if(!s)return;er.textContent='';const n=clone(S);for(const m of n.staff){if(m.login===s.dataset.link)delete m.login;if(m.id===s.value)m.login=s.dataset.link}try{await saveServer(n);notify('Зміни збережено.')}catch(ex){er.textContent=ex.message}await reload()});
 list.addEventListener('click',async e=>{const b=e.target.closest('[data-disable]');if(b&&confirm('Відключити доступ для '+b.dataset.disable+'?')){b.disabled=true;try{await api('/api/team/disable','POST',{name:b.dataset.disable});await reload()}catch(ex){er.textContent=ex.message;b.disabled=false}}});
 pane.querySelector('#journal').onclick=journalDialog;
 try{await reload()}catch(ex){er.textContent=ex.message}
 }};
 window.SalonServer=ctl;
 function passwordDialog(){
  openDialog('Мій пароль','<p class="sub">Логін: '+E(d.user.name)+'. Після зміни інші пристрої з цим логіном вийдуть із CRM.</p><form id="password-form" class="form-grid">'+input('Поточний пароль','current','password','maxlength="160" autocomplete="current-password"')+input('Новий пароль, від 12 символів','password','password','minlength="12" maxlength="160" autocomplete="new-password"')+input('Новий пароль ще раз','repeat','password','maxlength="160" autocomplete="new-password"')+'<div class="error full" role="alert"></div><button class="btn primary full">Змінити пароль</button></form>');
  const f=document.querySelector('#password-form'),er=f.querySelector('.error'),btn=f.querySelector('button');
  f.addEventListener('submit',async e=>{e.preventDefault();const {current,password,repeat}=Object.fromEntries(new FormData(f));er.textContent='';
   if(password!==repeat){er.textContent='Нові паролі не збігаються.';return}
   btn.disabled=true;try{await api('/api/password','POST',{current,password});document.querySelector('#dialog').close();notify('Пароль змінено.')}catch(ex){if(ex.status===401)return location.reload();er.textContent=ex.message}finally{btn.disabled=false}});
 }
 const meta=sidebar.querySelector('.local');meta.innerHTML='<span class="chip" title="Поточний користувач">● '+E(d.user.name)+'</span><div class="account-actions"><button type="button" id="my-password" class="btn tiny" title="Змінити мій пароль">Пароль</button><button type="button" id="server-logout" class="btn tiny">Вийти</button></div>';
 sidebar.querySelector('#my-password').onclick=passwordDialog;
 sidebar.querySelector('#server-logout').onclick=async()=>{try{await api('/api/logout','POST');location.reload()}catch(e){toast.textContent=e.message}};
 if(d.user.role!=='owner')for(const k of ['staff','services','economy','settings'])sidebar.querySelector('[data-nav='+k+']').remove();
 for(const tag of document.querySelectorAll('script[data-src]')){const script=document.createElement('script');script.src=tag.dataset.src;script.async=false;document.body.append(script)}
 setInterval(async()=>{if(document.hidden||document.querySelector('#dialog').open||document.activeElement?.matches('input,select,textarea'))return;
  try{const updated=await api('/api/data');if(updated.rev>rev&&window.salonRefresh){rev=updated.rev;window.salonRefresh(updated.data)}}catch(e){if(e.status===401)location.reload()}
 },10000);
}catch(e){app.innerHTML='<section class="panel"><h1>Не вдалося відкрити CRM</h1><p>'+E(e.message)+'</p><a href="/">Спробувати ще раз</a></section>'}
})();

'use strict';
// Навігація, відмальовка та диспетчер подій. Завантажується останнім.
const moved={schedule:'staff',data:'settings'}; // addresses from before the sections were regrouped
function page(){const h=location.hash.slice(1),v=moved[h]||h;const open=[['calendar','bookView'],['clients','clientView'],['staff','teamView'],['services','serviceView'],['supplies','supplyView'],['economy','economy'],['certificates','certView'],['me']].filter(([n,k])=>n==='me'?window.SalonServer?.user.card:can(k)).map(([n])=>n);if(isOwner()||can('fieldEdit'))open.push('settings');return open.includes(v)?v:open[0]||'none'}
let lastPage;
const phone=()=>innerWidth<=640;
// Телефон: години в графіку команди коротко («9–19»).
function shortTimes(){document.querySelectorAll('.team-week strong,.team-week .salon-row td').forEach(e=>e.childNodes.forEach(n=>{if(n.nodeType===3)n.nodeValue=n.nodeValue.replace(/(\d+):00/g,'$1').replace(/\b0(\d)/g,'$1')}))}
// Телефон: нижня навігація з чотирьох головних розділів, решта розділів і акаунт у «Ще».
function phoneNav(){
 const nav=$('.sidebar nav');if(!nav)return;
 const rank=['calendar','clients','staff','economy','me','services','supplies','certificates','settings'],links=[...nav.querySelectorAll('[data-nav]')].sort((a,b)=>rank.indexOf(a.dataset.nav)-rank.indexOf(b.dataset.nav));
 links.forEach((a,i)=>{a.style.setProperty('--o',i);a.classList.toggle('more-item',i>3)});
 nav.insertAdjacentHTML('beforeend','<button type="button" class="more-btn" aria-haspopup="true" aria-expanded="false" style="--o:99"><span aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg></span>Ще</button>');
 const btn=nav.querySelector('.more-btn'),sheet=document.createElement('div');sheet.id='more';sheet.hidden=true;document.body.append(sheet);
 const close=()=>{sheet.hidden=true;btn.setAttribute('aria-expanded','false')};
 btn.onclick=()=>{
  if(!sheet.hidden)return close();
  const user=$('.sidebar .local .chip'),pass=$('#my-password'),out=$('#server-logout');
  sheet.innerHTML=(user?'<p class="sub">'+esc(user.textContent.replace('● ',''))+'</p>':'')+links.filter(a=>a.classList.contains('more-item')).map(a=>'<a href="'+esc(a.getAttribute('href'))+'">'+a.innerHTML+'</a>').join('')+(pass?'<button type="button" data-more="#my-password">Пароль</button>':'')+(out?'<button type="button" data-more="#server-logout">Вийти</button>':'');
  sheet.hidden=false;btn.setAttribute('aria-expanded','true');
 };
 sheet.onclick=e=>{const t=e.target.closest('a,button');if(!t)return;close();if(t.dataset.more)$(t.dataset.more).click()};
 document.addEventListener('click',e=>{if(!e.target.closest('#more,.more-btn'))close()});
 addEventListener('hashchange',close);addEventListener('keydown',e=>{if(e.key==='Escape')close()});
}
function render(){
 const p=page();app.dataset.page=p;if(p!==lastPage&&phone())scrollTo(0,0);lastPage=p;$('.more-btn')?.toggleAttribute('data-on',!!$('.more-item[data-nav='+p+']'));document.querySelectorAll('[data-nav]').forEach(a=>a.dataset.nav===p?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 app.innerHTML=(warning?'<div class="notice" role="alert">'+esc(warning)+'</div>':'')+(p==='calendar'||p==='me'?supplyAlerts():'')+({calendar,clients,staff:staffPage,me:cabinet,services,supplies,economy,certificates,settings,none:()=>head('Немає доступу','Для вашої ролі ще не відкрито жодного розділу. Зверніться до власника.')}[p]());
 fitCalendar();nowLine(true);markTargets();if(phone())shortTimes();
 if(p==='settings'&&window.SalonServer){window.SalonServer.mountTeam();mountTelegram()}
 if(p==='me')mountPay();
}
document.addEventListener('submit',async e=>{
 const f=e.target;if(!f.dataset.form)return;e.preventDefault();
 if(f.dataset.saving)return;f.dataset.saving='yes';const submitter=f.querySelector('button[type=submit],button:not([type])');if(submitter)submitter.disabled=true;
 const type=f.dataset.form,id=f.dataset.id,fd=new FormData(f),next=clone(S);
 try{
 if(Object.hasOwn(forms,type))forms[type](fd,next,id);
 if(window.SalonServer)await saveServer(next);else save(next);if(type==='book'&&!id)localStorage.removeItem(DRAFT);if(dlg.open)dlg.close();render();notify(scheduleNote(type));
 }catch(error){err(f,error.message||'Не вдалося зберегти зміни.')}finally{delete f.dataset.saving;if(submitter)submitter.disabled=false}
});
document.addEventListener('click',async e=>{
 const btn=e.target.closest('[data-act]');if(!btn)return;
 const a=btn.dataset.act,v=btn.dataset.id;
 try{
 if(Object.hasOwn(actions,a))await actions[a](v,btn);
 }catch(error){const f=btn.closest('form');if(f)err(f,error.message);else notify(error.message)}
});
if(!window.SalonServer?.user.card)$('[data-nav=me]')?.remove();
phoneNav();
// Гарячі клавіші на ПК: лише цифри, і лише коли курсор не в полі вводу.
const hotkeys=[['1','Новий запис','bookEdit',()=>bookingDialog()],['2','Клієнти','clientView',()=>location.hash='clients'],['3','Календар','bookView',()=>location.hash='calendar']];
actions.hotkeys=()=>openDialog('Гарячі клавіші','<dl class="keys">'+hotkeys.filter(k=>can(k[2])).map(k=>'<dt><kbd>'+k[0]+'</kbd></dt><dd>'+k[1]+'</dd>').join('')+'</dl><p class="sub">Працюють, коли курсор не в полі вводу.</p>');
$('.sidebar .local')?.insertAdjacentHTML('beforeend',b('Гарячі клавіші','hotkeys','','tiny keys-btn'));
document.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey||e.repeat||dlg.open||e.target.closest?.('input,select,textarea,[contenteditable]'))return;
 const k=hotkeys.find(k=>k[0]===e.key);if(!k||!can(k[2]))return;
 e.preventDefault();k[3]();
});
window.salonFresh=(data)=>{S=data};
window.salonRefresh=(data)=>{S=data;render()};
addEventListener('hashchange',render);addEventListener('resize',fitCalendar);setInterval(nowLine,30000);
render();

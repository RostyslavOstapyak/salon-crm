'use strict';
// Навігація, відмальовка та диспетчер подій. Завантажується останнім.
const moved={schedule:'staff',data:'settings'}; // addresses from before the sections were regrouped
function page(){const h=location.hash.slice(1),v=moved[h]||h;const open=[['calendar','bookView'],['clients','clientView'],['staff','teamView'],['services','serviceView'],['economy','economy'],['me']].filter(([n,k])=>n==='me'?window.SalonServer?.user.card:can(k)).map(([n])=>n);if(isOwner())open.push('settings');return open.includes(v)?v:open[0]||'none'}
function render(){
 const p=page();app.dataset.page=p;document.querySelectorAll('[data-nav]').forEach(a=>a.dataset.nav===p?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 app.innerHTML=(warning?'<div class="notice" role="alert">'+esc(warning)+'</div>':'')+({calendar,clients,staff:staffPage,me:cabinet,services,economy,settings,none:()=>head('Немає доступу','Для вашої ролі ще не відкрито жодного розділу. Зверніться до власника.')}[p]());
 fitCalendar();nowLine(true);markTargets();
 if(p==='settings'&&window.SalonServer)window.SalonServer.mountTeam();
 if(p==='me')mountPay();
}
document.addEventListener('submit',async e=>{
 const f=e.target;if(!f.dataset.form)return;e.preventDefault();
 if(f.dataset.saving)return;f.dataset.saving='yes';const submitter=f.querySelector('button[type=submit],button:not([type])');if(submitter)submitter.disabled=true;
 const type=f.dataset.form,id=f.dataset.id,fd=new FormData(f),next=clone(S);
 try{
 if(Object.hasOwn(forms,type))forms[type](fd,next,id);
 if(window.SalonServer)await saveServer(next);else save(next);if(dlg.open)dlg.close();render();notify(scheduleNote(type));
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
window.salonFresh=(data)=>{S=data};
window.salonRefresh=(data)=>{S=data;render()};
addEventListener('hashchange',render);addEventListener('resize',fitCalendar);setInterval(nowLine,30000);
render();

'use strict';
// Клієнти.
function clients(){return head('Клієнти','Контакти та історія візитів.',can('clientEdit')?b('+ Клієнт','new-client','','primary'):'')+panel('<div class="find">'+input('search','search',search,'placeholder="Ім’я або телефон" aria-label="Пошук клієнтів"')+'</div><div id="client-list">'+clientList()+'</div>','list-panel')}
function clientList(){const q=search.trim().toLowerCase(),p=C.phone(search);return S.clients.filter(x=>!q||x.name.toLowerCase().includes(q)||(p&&C.phone(x.phone).includes(p))).slice().sort((a,b)=>a.name.localeCompare(b.name,'uk')).map(x=>'<button type="button" class="entry row-link" data-act="client-card" data-id="'+esc(x.id)+'"><span class="entry-data"><strong>'+esc(x.name)+'</strong><span class="sub">'+esc(x.phone)+' · Візитів: '+S.bookings.filter(a=>a.clientId===x.id).length+'</span></span><span aria-hidden="true">›</span></button>').join('')||empty('Клієнтів не знайдено.')}
function clientDialog(old){openDialog(old?'Редагувати клієнта':'Новий клієнт',form('client',old?.id,field('Ім’я',input('name','text',old?.name||'','required maxlength="120"'))+field('Телефон',input('phone','tel',old?.phone||'','required maxlength="40"'))))}
function clientCard(id){const c=find(S.clients,id);if(!c)return;const hist=S.bookings.filter(a=>a.clientId===id).sort((a,b)=>b.date.localeCompare(a.date)||b.start-a.start);
 openDialog(esc(c.name),'<p>'+esc(c.phone)+(can('clientEdit')?' '+b('Редагувати','edit-client',id,'tiny'):'')+'</p><h3>Історія візитів</h3>'+(hist.map(a=>'<div class="notice">'+esc(dateLabel(a.date))+' · '+C.time(a.start)+' · '+esc(a.serviceName)+' '+status(a)+'</div>').join('')||empty('Візитів ще немає.')))}
function cleanClient(next,name,phone,excluded=''){name=String(name||'').trim();phone=String(phone||'').trim();const normalized=C.phone(phone);if(!name||normalized.length<7||normalized.length>15)throw Error('Вкажіть ім’я та коректний телефон (7–15 цифр).');const old=next.clients.find(x=>x.id!==excluded&&C.phone(x.phone)===normalized);if(old)throw Error('Такий номер вже є у клієнта '+old.name+'. Виберіть наявну картку.');return {name,phone}}
forms['client']=(fd,next,id)=>{const v={id:id||C.id(),...cleanClient(next,fd.get('name'),fd.get('phone'),id)};if(id)Object.assign(find(next.clients,id),v);else next.clients.push(v)};
Object.assign(actions,{
 'new-client':()=>clientDialog(),
 'edit-client':v=>clientDialog(find(S.clients,v)),
 'client-card':v=>clientCard(v)
});
document.addEventListener('input',e=>{if(e.target.name==='search'){search=e.target.value;$('#client-list').innerHTML=clientList()}});

'use strict';
// Запис клієнта: діалог і збереження.
function bookingView(a){
 const c=find(S.clients,a.clientId),row=(k,v)=>'<p><span class="muted">'+k+':</span> '+v+'</p>',mine=ownCard(a.staffId);
 const tools=(can('bookCancel')&&mine&&C.active(a)?b('Скасувати запис','cancel-book',a.id,'danger'):'')+(can('bookEdit')&&mine?b('Редагувати','change-book',a.id,'primary'):'');
 openDialog('Запис',row('Клієнт',esc(c?.name||'—'))+row('Телефон',esc(can('clientView')&&c?.phone||'—'))+row('Послуга',esc(a.serviceName)+' · '+a.duration+' хв')+row('Майстер',esc(nameOf(S.staff,a.staffId)))+row('Час',esc(dateLabel(a.date))+' · '+C.time(a.start)+'–'+C.time(a.start+a.duration))+row('Статус',status(a))+(tools?'<div class="form-actions">'+tools+'</div>':''));
}
function bookingDialog(old=null,staffId='',start=null){
 if(!can('bookEdit')||old&&!ownCard(old.staffId))return;
 if(!masters().length||!S.services.length)return openDialog('Потрібні майстер і послуга',!isOwner()?'<p class="sub">Власник ще не додав майстрів або послуги.</p>':'<p class="sub">Додайте майстра й послугу у відповідних розділах.</p><div class="actions"><a class="btn" href="#staff" data-act="close">Майстри</a><a class="btn" href="#services" data-act="close">Послуги</a></div>');
 const choice=old?.serviceId||S.services.find(x=>x.staffIds.includes(staffId))?.id||S.services[0].id;
 const m=old?.staffId||staffId||find(S.services,choice).staffIds[0]||'';
 const d=old?.date||picked;
 const initial=old?.start??start??C.free(S,m,d,find(S.services,choice).duration)[0]??(C.venue(S,d)?.from??540);
 const client=old?.clientId||'';
 const x=old?status(old)+' <span class="muted">'+esc(old.serviceName)+' · '+old.duration+' хв · '+fmt(old.price)+'</span>':'';
 openDialog(old?'Редагувати запис':'Новий запис',x+form('book',old?.id,
 field('Клієнт',select('clientId',opt('','Виберіть клієнта',client)+(can('clientEdit')?opt('__new','+ Новий клієнт',client):'')+S.clients.slice().sort((a,b)=>a.name.localeCompare(b.name,'uk')).map(c=>opt(c.id,c.name+(can('clientView')?' · '+c.phone:''),client)).join('')),true)+
 '<div id="new-client-fields" class="form-grid full" hidden>'+field('Ім’я',input('inlineName','text','','maxlength="120"'))+field('Телефон',input('inlinePhone','tel','','maxlength="40"'))+'</div>'+
 field('Послуга',select('serviceId',S.services.map(x=>opt(x.id,x.name+' · '+x.duration+' хв',choice)).join('')))+field('Майстер',select('staffId',opt('','Виберіть майстра',m)+masters().filter(x=>ownCard(x.id)).map(x=>opt(x.id,x.name,m)).join('')))+
 field('Дата',input('date','date',d,'required'))+field('Початок',input('start','time',C.time(initial),'required'))+
 field('Статус',select('status',Object.entries(C.statuses).filter(([k])=>can('bookCancel')||k!=='cancelled'||old?.status===k).map(([k,v])=>opt(k,v,old?.status||'booked')).join('')),true)+
 '<div class="full"><div id="slot-hints" class="slots"></div></div>',old?'Зберегти зміни':'Створити запис'));
 if(!client&&!S.clients.length&&can('clientEdit'))db.querySelector('[name=clientId]').value='__new';
 bookingFields(db.querySelector('form'),old);
}
function bookingFields(f,old){
 const inf=f.querySelector('#new-client-fields'), newClient=f.elements.clientId.value==='__new';
 inf.hidden=!newClient; inf.style.display=newClient?'grid':'none';
 f.elements.inlineName.required=newClient;f.elements.inlinePhone.required=newClient;
 const srv=find(S.services,f.elements.serviceId.value);
 const validStaff=x=>srv?.staffIds.includes(x.id)||(old?.serviceId===srv?.id&&old?.staffId===x.id);
 const m=f.elements.staffId, prev=m.value;
 m.innerHTML=opt('','Виберіть майстра','')+masters().filter(x=>ownCard(x.id)&&validStaff(x)).map(x=>opt(x.id,x.name,prev)).join('');
 if(!m.value&&m.options.length===2)m.selectedIndex=1;
 const d=f.elements.date.value, dur=old&&old.serviceId===srv?.id?old.duration:srv?.duration;
 const slots=dur&&C.dateOK(d)&&m.value?C.free(old?{...S,bookings:S.bookings.filter(a=>a.id!==old.id)}:S,m.value,d,dur):[];
 f.querySelector('#slot-hints').innerHTML=slots.length?'<span class="muted">Найближчі слоти:</span>'+slots.slice(0,8).map(n=>b(C.time(n),'use-time',C.time(n),'tiny')).join(''):'<span class="muted">'+(m.value?'Готових слотів на цю дату не знайдено.':'Виберіть майстра для підказок часу.')+'</span>';
}
forms['book']=(fd,next,id)=>{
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
 };
Object.assign(actions,{
 'new-book':()=>bookingDialog(),
 'slot':v=>{const [m,n]=v.split('|');bookingDialog(null,m,Number(n))},
 'edit-book':v=>bookingView(find(S.bookings,v)),
 'change-book':v=>bookingDialog(find(S.bookings,v)),
 'cancel-book':async v=>{const n=clone(S);find(n.bookings,v).status='cancelled';await saveServer(n);dlg.close();render();notify('Запис скасовано.')},
 'use-time':v=>db.querySelector('[name=start]').value=v
});
document.addEventListener('change',e=>{
 const f=e.target.closest('[data-form=book]');if(f&&['clientId','serviceId','staffId','date'].includes(e.target.name))bookingFields(f,find(S.bookings,f.dataset.id));
});

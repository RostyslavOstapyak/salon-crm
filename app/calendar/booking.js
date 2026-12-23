'use strict';
// Запис клієнта: діалог, збереження та перенесення.
// moving: the booking being placed; moving.first is the other one's new place, not saved yet.
let moving=null,pending=null,drag=null;
const movable=a=>can('bookEdit')&&ownCard(a.staffId)&&C.active(a);
const moveAttr=a=>(moving&&(a.id===moving.id||a.id===moving.first?.id)?'data-moving ':'')+(movable(a)&&matchMedia('(pointer:fine)').matches?'draggable="true"':'');
const placeText=a=>dayShort(a.date)+' '+C.time(a.start)+' · '+nameOf(S.staff,a.staffId);
const moveLine=v=>'<p><strong>'+esc(nameOf(S.clients,v.clientId))+'</strong><br>'+esc(placeText(find(S.bookings,v.id)))+' → '+esc(placeText(v))+'</p>';
function moveBar(){
 const a=moving&&find(S.bookings,moving.id);if(!a){moving=null;return ''}
 return '<div class="notice move-bar" role="status"><span>Новий час для <strong>'+esc(nameOf(S.clients,a.clientId))+'</strong> ('+a.duration+' хв): натисніть у календарі.</span>'+b('Скасувати','move-stop','','tiny')+'</div>';
}
// Columns that can take the booking being moved are lit, the rest are dimmed.
function markTargets(){
 const id=drag?.id||moving?.id,a=id&&find(S.bookings,id),srv=a&&find(S.services,a.serviceId);
 const ok=(m,d)=>ownCard(m)&&(m===a.staffId||Boolean(srv?.staffIds.includes(m)))&&C.segments(S,m,d).length>0;
 for(const t of app.querySelectorAll('[data-m][data-d]')){const on=Boolean(a)&&ok(t.dataset.m,t.dataset.d);t.classList.toggle('drop-ok',on);t.classList.toggle('drop-no',Boolean(a)&&!on)}
 for(const h of app.querySelectorAll('[data-col]'))h.classList.toggle('drop-no',Boolean(a)&&!ok(h.dataset.col,picked));
}
function confirmMove(list){
 pending=list;
 openDialog('Перенести?',list.map(moveLine).join('')+'<div class="form-actions">'+b('Скасувати','move-stop')+b('Підтвердити','move-save','','primary')+'</div>');
}
function placeBooking(staffId,date,start){
 const a=moving&&find(S.bookings,moving.id);if(!a||!movable(a)||!ownCard(staffId))return;
 const v={...a,staffId,date,start},first=moving.first;
 if(!first){
  if(a.staffId===staffId&&a.date===date&&a.start===start)return;
  const busy=S.bookings.filter(x=>x.id!==a.id&&x.staffId===staffId&&x.date===date&&C.occupies(x)&&C.overlaps(C.interval(x),C.interval(v)));
  // The place itself must suit the booking before anything is said about the other one.
  const p=C.slotProblem(S,v,false)||(busy.length>1?'Цей час перетинається з кількома записами.':busy[0]&&!movable(busy[0])?'Цей час зайнятий записом, який не можна перенести.':'');
  if(p)return notify(p);
  if(busy.length)return busyDialog(v,a,busy[0]);
 }
 const list=first?[first,v]:[v],p=C.moveProblem(S,list);
 if(p)return notify(p);
 confirmMove(list);
}
function busyDialog(v,a,other){
 const swap=[{...a,staffId:other.staffId,date:other.date,start:other.start},{...other,staffId:a.staffId,date:a.date,start:a.start}],no=C.moveProblem(S,swap);
 pending={swap,first:v,other:other.id};
 openDialog('Час зайнятий','<p>'+esc(placeText(other))+': <strong>'+esc(nameOf(S.clients,other.clientId))+'</strong>, '+esc(other.serviceName)+' · '+other.duration+' хв</p>'+(no?'<p class="sub">Поміняти місцями не можна. '+esc(no)+'</p>':'')+'<div class="form-actions">'+b('Скасувати','move-stop')+b('Перенести другий запис','move-other')+(no?'':b('Поміняти місцями','move-swap','','primary'))+'</div>');
}
function dropPlace(e,grab){
 const t=e.target.closest('[data-m][data-d]');if(!t)return null;
 const g=t.closest('[data-minutes]').dataset,r=t.getBoundingClientRect(),n=+g.from+(e.clientY-r.top)/r.height*g.minutes;
 return [t.dataset.m,t.dataset.d,grab===undefined?Math.floor(n/15)*15:Math.round((n-grab)/15)*15];
}
// In move mode a tap on the grid picks the place instead of opening anything.
document.addEventListener('click',e=>{
 if(!moving)return;const at=dropPlace(e);if(!at)return;
 e.preventDefault();e.stopPropagation();
 const cell=e.target.closest('.cell'),other=e.target.closest('.appt');
 if(cell)at[2]=+cell.dataset.id.split('|')[1];else if(other)at[2]=find(S.bookings,other.dataset.id).start;
 placeBooking(...at);
},true);
document.addEventListener('dragstart',e=>{
 const x=e.target.closest?.('.appt[draggable]');if(!x)return;
 const a=find(S.bookings,x.dataset.id),r=x.getBoundingClientRect();
 drag={id:a.id,grab:(e.clientY-r.top)/r.height*a.duration};e.dataTransfer.setData('text/plain',a.id);e.dataTransfer.effectAllowed='move';
 // Chrome drops the drag if the source's surroundings change inside dragstart.
 setTimeout(markTargets);
});
document.addEventListener('dragover',e=>{if(drag&&e.target.closest('[data-m][data-d]'))e.preventDefault()});
document.addEventListener('dragend',()=>{drag=null;markTargets()});
document.addEventListener('drop',e=>{
 if(!drag)return;const at=dropPlace(e,drag.grab);if(!at)return;
 e.preventDefault();moving={id:drag.id};drag=null;
 placeBooking(...at);
 // A refused or unchanged drop leaves no move mode behind.
 if(!dlg.open)moving=null;
 markTargets();
});
// Cancelling a single booking asks nothing; the toast keeps an undo for 8 seconds.
async function cancelBooks(ids){
 const n=clone(S);for(const id of ids)find(n.bookings,id).status='cancelled';
 const toast=await saveUndoable(n,ids.map(id=>['bookings',id]),ids.length>1?'Скасовано записів: '+ids.length+'.':'Запис скасовано.');
 dlg.close();render();toast();
}
const QUICK=[['confirmed','Підтвердити'],['done','Завершено'],['noshow','Не прийшов']];
function bookingView(a){
 const c=find(S.clients,a.clientId),row=(k,v)=>'<p><span class="muted">'+k+':</span> '+v+'</p>',mine=ownCard(a.staffId);
 const quick=can('bookEdit')&&mine?QUICK.filter(([k])=>k==='confirmed'?a.status==='booked':C.active(a)).map(([k,l])=>b(l,'set-status',a.id+'|'+k,k==='confirmed'?'primary':'')).join(''):'';
 const tools=quick+(movable(a)?b('Перенести','move-start',a.id):'')+(can('bookCancel')&&mine&&C.active(a)?b('Скасувати запис','cancel-book',a.id,'danger'):'')+(can('bookEdit')&&mine?b('Редагувати','change-book',a.id,'primary'):'');
 openDialog('Запис',(a.online?'<p><span class="badge">Онлайн-запис</span>'+(a.onlineName?' <span class="muted">у формі: '+esc(a.onlineName)+'</span>':'')+'</p>':'')+row('Клієнт',esc(c?.name||(can('clientView')&&C.telShow(c?.phone))||'—')+' '+noShowBadge(a.clientId))+row('Телефон',can('clientView')&&c?.phone?'<a href="tel:'+esc(c.phone.replace(/[^\d+]/g,''))+'">'+esc(C.telShow(c.phone))+'</a>':'—')+row('Послуга',esc(a.serviceName)+' · '+a.duration+' хв')+row('Майстер',esc(nameOf(S.staff,a.staffId)))+row('Час',esc(dateLabel(a.date))+' · '+C.time(a.start)+'–'+C.time(a.start+a.duration))+row('Статус',status(a))+(a.series?row('Повторюваний','так, запис із серії'):'')+(can('serviceView')||can('economy')?row('Сума',fmt(C.due(a))+(a.discount?' <span class="muted">(за прайсом '+fmt(a.price)+')</span>':'')+(a.pay?' · '+C.payMethods[a.pay]+(a.certSum!==undefined?' '+fmt(a.certSum):''):'')):'')+(tools?'<div class="form-actions">'+tools+'</div>':''));
}
const byPriority=(a,b)=>(a.priority||100)-(b.priority||100);
// Most booked service first; ties keep the list order.
const popular=list=>{const n=new Map();for(const a of S.bookings)n.set(a.serviceId,(n.get(a.serviceId)||0)+1);return list.slice().sort((x,y)=>(n.get(y.id)||0)-(n.get(x.id)||0))[0]};
const anyMaster='Будь-який вільний (за пріоритетом)';
// Історія клієнта: що було востаннє, щоб записати ще раз.
const lastVisits=(id,n=3)=>S.bookings.filter(a=>a.clientId===id&&(a.status==='done'||C.active(a)&&a.date<today())).sort((a,b)=>b.date.localeCompare(a.date)||b.start-a.start).slice(0,n);
const visitText=a=>a.date.slice(8)+'.'+a.date.slice(5,7)+' · '+a.serviceName+' · '+nameOf(S.staff,a.staffId);
// auto: the client was just chosen, so a master and time taken from a grid cell stay.
function useVisit(f,a,auto){
 const srv=find(S.services,a.serviceId),fixed=f.dataset.slot,m=f.elements.staffId;
 if(!srv||auto&&fixed&&!srv.staffIds.includes(m.value))return bookingFields(f);
 f.elements.serviceId.value=srv.id;bookingFields(f);
 if(!(auto&&fixed)&&srv.staffIds.includes(a.staffId)&&[...m.options].some(o=>o.value===a.staffId)){m.value=a.staffId;f.dataset.any=''}
 if(!fixed&&!f.dataset.timed){const d=f.elements.date.value,n=C.free(S,m.value,d,srv.duration).find(x=>d!==today()||x>=nowMinutes());if(n!==undefined)f.elements.start.value=C.time(n)}
 bookingFields(f);
}
function chooseClient(f,id){
 f.elements.clientId.value=id;
 if(f.dataset.form!=='book')return clientFields(f);
 const a=!f.dataset.id&&!f.dataset.touched&&lastVisits(id,1)[0];
 if(a)useVisit(f,a,true);else bookingFields(f,find(S.bookings,f.dataset.id));
}
// Найближче вільне вікно по всіх майстрах (або по одному), від дати, але не з минулого.
function freeButtons(serviceId,staffId,from,act){
 const srv=find(S.services,serviceId),d=from<today()?today():from;
 const ids=masters().filter(m=>!m.left&&!m.hidden&&ownCard(m.id)&&srv?.staffIds.includes(m.id)&&(!staffId||m.id===staffId)).sort(byPriority).map(m=>m.id);
 const day=k=>k===today()?'сьогодні':k===C.add(today(),1)?'завтра':dayShort(k);
 return C.nearestFree(S,serviceId,ids,d,d===today()?nowMinutes():0).map(x=>b(day(x.date)+' '+C.time(x.start)+', '+nameOf(S.staff,x.staffId).split(' ')[0],act,x.date+'|'+x.start+'|'+x.staffId,'tiny')).join('')||'<span class="muted">У найближчі 30 днів вільного часу немає.</span>';
}
function freeList(){db.querySelector('#free-found').innerHTML=freeButtons(db.querySelector('[name=freeService]').value,db.querySelector('[name=freeStaff]').value,today(),'free-book')}
function freeDialog(){
 if(!can('bookEdit')||!masters().length||!S.services.length)return;
 const top=popular(S.services).id;
 openDialog('Найближче вільне вікно','<div class="form-grid">'+field('Послуга',select('freeService',S.services.map(x=>opt(x.id,x.name+' · '+x.duration+' хв',top)).join('')))+field('Майстер',select('freeStaff',opt('','Будь-який','')+masters().filter(m=>!m.left&&!m.hidden&&ownCard(m.id)).map(m=>opt(m.id,m.name,'')).join('')))+'</div><div id="free-found" class="slots"></div>');
 freeList();
}
// Чернетка нового запису: переживає перезавантаження вкладки, лише на цьому пристрої й для того ж користувача.
const DRAFT='salon-crm-draft',draftAge=30*60000;
const draftNames=['clientId','clientSearch','inlineName','inlinePhone','serviceId','staffId','date','start','status','hasDiscount','discountValue','discountType','pay','certCode','certSum','note','repeat','repeatEvery','repeatUnit','repeatCount'];
// Що вибрано клітинкою календаря, чернетка не перебиває.
const draftSlot=['serviceId','staffId','date','start'];
const draftUser=()=>window.SalonServer?.user.name||'';
let reopen=[];
function saveDraft(){
 const f=dlg.open&&db.querySelector('form[data-form=book][data-id=""]');if(!f)return;
 const values={};for(const n of draftNames){const el=f.elements[n];if(el)values[n]=el.type==='checkbox'?el.checked:el.value}
 if(!['clientId','clientSearch','inlineName','inlinePhone','note'].some(n=>values[n]))return;
 try{localStorage.setItem(DRAFT,JSON.stringify({at:Date.now(),user:draftUser(),values,flags:{...f.dataset}}))}catch{}
}
function readDraft(){
 try{const d=JSON.parse(localStorage.getItem(DRAFT));if(d&&d.user===draftUser()&&Date.now()-d.at<draftAge)return d}catch{}
 localStorage.removeItem(DRAFT);return null;
}
function restoreDraft(f,slot){
 const d=readDraft();if(!d)return;
 const v={...d.values},el=n=>f.elements[n],put=n=>{if(!el(n)||v[n]===undefined||slot&&draftSlot.includes(n))return;if(el(n).type==='checkbox')el(n).checked=v[n];else el(n).value=v[n]};
 if(v.clientId!=='__new'&&!find(S.clients,v.clientId))v.clientId='';
 if(!find(S.services,v.serviceId))delete v.serviceId;
 if(!slot)for(const k of ['any','touched','timed','own'])if(d.flags?.[k]!==undefined)f.dataset[k]=d.flags[k];
 put('serviceId');bookingFields(f);
 for(const n of draftNames)put(n);
 bookingFields(f);
 f.insertAdjacentHTML('afterbegin','<div class="notice draft-note" role="status"><span>Відновлено незавершений запис</span>'+b('Очистити','draft-clear','','tiny')+'</div>');
}
for(const type of ['input','change','click'])document.addEventListener(type,e=>{if(e.target.closest?.('form[data-form=book]'))setTimeout(saveDraft)});
addEventListener('pagehide',saveDraft);
// Поля серії з'являються лише в новому записі, коли власник увімкнув повторювані записи.
const repeatUnits={day:['день','дні','днів'],week:['тиждень','тижні','тижнів'],month:['місяць','місяці','місяців']};
const repeatFields=()=>'<label class="check full"><input type="checkbox" name="repeat"> Повторювати кожні</label><div id="repeat-box" class="form-grid full" hidden>'+field('Інтервал',input('repeatEvery','number',1,'min="1" max="30" step="1" inputmode="numeric"'))+field('Одиниця',select('repeatUnit',Object.entries(repeatUnits).map(([k,v])=>opt(k,v[0],'week')).join('')))+field('Скільки записів',input('repeatCount','number',5,'min="2" max="'+C.seriesMax+'" step="1" inputmode="numeric"'),true)+'<p id="repeat-info" class="full sub" role="status"></p></div>';
// Дати серії з полів форми або null, якщо значення некоректні.
function seriesOf(date,every,unit,count){
 every=Number(every);count=Number(count);
 return C.dateOK(date)&&Number.isInteger(every)&&every>=1&&every<=30&&Object.hasOwn(repeatUnits,unit)&&Number.isInteger(count)&&count>=2&&count<=C.seriesMax?C.seriesDates(date,every,unit,count):null;
}
function repeatInfo(f){
 const box=f.querySelector('#repeat-box');if(!box)return;
 const on=f.elements.repeat.checked;box.hidden=!on;box.style.display=on?'grid':'none';
 // Сховані поля не повинні блокувати збереження звичайного запису.
 for(const n of ['repeatEvery','repeatCount'])f.elements[n].disabled=!on;
 if(!on)return;
 const every=f.elements.repeatEvery.value,unit=f.elements.repeatUnit.value,list=seriesOf(f.elements.date.value,every,unit,f.elements.repeatCount.value);
 box.querySelector('#repeat-info').textContent=list?'Буде створено '+C.plural(list.length,['запис','записи','записів'])+' з інтервалом '+C.plural(Number(every),repeatUnits[unit])+': '+list.slice(0,3).map(shortDate).join(', ')+(list.length>3?'…':''):'Інтервал від 1 до 30, записів від 2 до '+C.seriesMax+'.';
}
function bookingDialog(old=null,staffId='',start=null,preset={}){
 if(!can('bookEdit')||old&&!ownCard(old.staffId))return;
 reopen=[old,staffId,start,preset];
 if(!masters().length||!S.services.length)return openDialog('Потрібні майстер і послуга',!isOwner()?'<p class="sub">Власник ще не додав майстрів або послуги.</p>':'<p class="sub">Додайте майстра й послугу у відповідних розділах.</p><div class="actions"><a class="btn" href="#staff" data-act="close">Майстри</a><a class="btn" href="#services" data-act="close">Послуги</a></div>');
 const choice=old?.serviceId||preset.serviceId||popular(S.services.filter(x=>x.staffIds.includes(staffId)))?.id||popular(S.services).id;
 const m=old?.staffId||staffId||[...masters()].filter(x=>!x.left&&!x.hidden&&ownCard(x.id)&&find(S.services,choice).staffIds.includes(x.id)).sort(byPriority)[0]?.id||'';
 const d=old?.date||preset.date||picked;
 const initial=old?.start??start??C.free(S,m,d,find(S.services,choice).duration)[0]??(C.venue(S,d)?.from??540);
 const client=old?.clientId||preset.clientId||'';
 const x=old?status(old)+' <span class="muted">'+esc(old.serviceName)+' · '+old.duration+' хв · '+fmt(old.price)+'</span>':'';
 openDialog(old?'Редагувати запис':'Новий запис',x+form('book',old?.id,
 '<div class="field full">Клієнт'+input('clientId','hidden',client)+input('clientSearch','search','','placeholder="'+(can('clientView')?'Ім’я або телефон':'Ім’я клієнта')+'" aria-label="Пошук клієнта" autocomplete="off"')+'<div id="client-found"></div></div>'+
 '<div id="new-client-fields" class="form-grid full" hidden>'+field('Ім’я',nameInput('inlineName',''))+field('Телефон',phoneInput('inlinePhone',''))+'</div>'+
 field('Послуга',select('serviceId',S.services.map(x=>opt(x.id,x.name+' · '+x.duration+' хв',choice)).join('')))+'<div id="service-pics" class="full service-pics" role="group" aria-label="Послуга за картинкою"></div>'+field('Майстер',select('staffId',opt('',anyMaster,m)+masters().filter(x=>ownCard(x.id)&&(!x.left&&!x.hidden||x.id===old?.staffId)).map(x=>opt(x.id,x.name,m)).join('')))+
 field('Дата',input('date','date',d,'required'))+field('Початок',input('start','time',C.time(initial),'required'))+
 field('Статус',select('status',Object.entries(C.statuses).filter(([k])=>can('bookCancel')||k!=='cancelled'||old?.status===k).map(([k,v])=>opt(k,v,old?.status||'booked')).join('')),true)+
 '<label class="check full"><input type="checkbox" name="hasDiscount"'+(old?.discount?' checked':'')+'> Знижка</label><div id="discount-box" class="form-grid full">'+field('Знижка',input('discountValue','number',old?.discount?.value??'','min="0.01" step="0.01"'))+field('Одиниця',select('discountType',opt('sum','грн',old?.discount?.type)+opt('pct','%',old?.discount?.type)))+'</div><p id="to-pay" class="full" role="status"></p>'+
 field('Оплата',select('pay',opt('','Не вказано',old?.pay||'')+Object.entries(C.payMethods).filter(([k])=>k!=='cert'||can('certEdit')||old?.pay==='cert').map(([k,v])=>opt(k,v,old?.pay)).join('')),true)+
 (can('certEdit')?'<div id="cert-box" class="form-grid full" hidden>'+field('Код сертифіката',input('certCode','text',linkedCert(old)?.code||'','maxlength="12" autocomplete="off" autocapitalize="characters" placeholder="ABC-234"'))+field('Списати, грн',input('certSum','number',old?.certSum??'','min="0.01" step="0.01" placeholder="усе можливе"'))+'<p id="cert-info" class="full" role="status"></p></div>':'')+
 (!old&&S.recurring?repeatFields():'')+
 '<label class="field full">Нотатка<textarea name="note" rows="2" maxlength="200">'+esc(old?.note||'')+'</textarea></label>'+'<div class="full"><div id="slot-hints" class="slots"></div><p id="slot-why" class="slot-why" role="status"></p><div class="slots">'+b('Найближче вільне','form-free','','tiny')+'<span id="form-free" class="slots"></span></div></div>',old?'Зберегти зміни':'Створити запис'));
 if(!client&&!S.clients.length&&can('clientEdit'))db.querySelector('[name=clientId]').value='__new';
 const f=db.querySelector('form');
 if(start!==null)f.dataset.slot='1';
 if(preset.serviceId)f.dataset.touched='1';
 if(preset.requestId){
  f.dataset.touched='1';f.insertAdjacentHTML('afterbegin',input('requestId','hidden',preset.requestId));
  f.elements.inlineName.value=preset.name;f.elements.inlinePhone.value=preset.phone;f.elements.note.value=preset.note;
 }
 bookingFields(f,old);
 // Форма з готовими клієнтом, датою чи послугою чернетку не бере.
 if(!old&&!preset.fresh&&!preset.requestId&&!preset.clientId&&!preset.date&&!preset.serviceId)restoreDraft(f,start!==null||Boolean(staffId));
}
// The chosen client, or the matches for what is typed; phones only for those who may see clients.
function clientPicker(f){
 const id=f.elements.clientId.value,s=f.elements.clientSearch,q=s.value.trim().toLowerCase();
 const label=c=>esc(c.name)+(can('clientView')?' <span class="muted">'+esc(C.telShow(c.phone))+'</span>':'');
 const row=(html,v)=>'<button type="button" class="entry row-link" data-act="pick-client" data-id="'+esc(v)+'"><span class="entry-data">'+html+'</span></button>';
 const out=f.querySelector('#client-found');
 s.hidden=Boolean(id);
 if(id)return void(out.innerHTML='<div class="entry"><span class="entry-data">'+(id==='__new'?'Новий клієнт':label(find(S.clients,id)))+'</span>'+b('Змінити','pick-client','','tiny')+'</div>'+visitPicks(f,id));
 const found=q?S.clients.filter(c=>!c.archived&&c.name.toLowerCase().includes(q)||can('clientView')&&C.phoneHas(c.phone,q)).sort((a,b)=>a.name.localeCompare(b.name,'uk')).slice(0,6):[];
 out.innerHTML=found.map(c=>row(label(c),c.id)).join('')+(q&&!found.length?empty('Клієнтів не знайдено.'):'')+(can('clientEdit')?row('+ Новий клієнт','__new'):'');
}
function visitPicks(f,id){
 const l=f.dataset.form!=='book'||f.dataset.id?[]:lastVisits(id).filter(a=>find(S.services,a.serviceId));
 return l.length?'<div class="slots visit-picks"><span class="muted">Останні візити:</span>'+l.map(a=>b(visitText(a),'use-visit',a.id,'tiny')).join('')+'</div>':'';
}
const linkedCert=a=>a&&(S.certificates||[]).find(c=>c.uses?.some(u=>u.booking===a.id));
// Що покриє введений код: рахується на копії, тим самим правилом, що й під час збереження.
function certInfo(f,a){
 const box=f.querySelector('#cert-box');if(!box)return;
 const on=f.elements.pay.value==='cert',done=f.elements.status.value==='done',out=box.querySelector('#cert-info'),code=f.elements.certCode.value.trim();
 box.hidden=!on;box.style.display=on?'grid':'none';
 for(const el of [f.elements.certCode,f.elements.certSum])el.closest('label').hidden=!done;
 if(!on)return;
 if(!done)return void(out.textContent='Сертифікат списується, коли запис «Завершено».');
 const c=code&&C.certByCode(S,code);f.elements.certSum.closest('label').hidden=c?.kind==='service';
 if(!code)return void(out.textContent='Введіть код із сертифіката.');
 const sum=f.elements.certSum.value,v={...a,id:f.dataset.id||'new',date:f.elements.date.value,status:'done',pay:'cert',...(sum?{certSum:Number(sum)}:{})},p=C.certApply(clone(S),v,code);
 out.textContent=p||(c.kind==='service'?'Сертифікат на послугу «'+c.service+'»':'Спишеться '+fmt(v.certSum)+', на сертифікаті лишиться '+fmt(C.money(C.certLeft(c)+(c.uses||[]).reduce((n,u)=>n+(u.booking===v.id?u.amount:0),0)-v.certSum)))+(C.due(v)>v.certSum?'. Доплата: '+fmt(C.money(C.due(v)-v.certSum)):'')+(c.paid?'.':'. Увага: сертифікат не оплачений.');
}
// Скільки коштує вибрана в формі послуга з урахуванням знижки.
function toPay(f,old){
 const on=f.elements.hasDiscount.checked,box=f.querySelector('#discount-box');
 box.hidden=!on;box.style.display=on?'grid':'none';
 const srv=find(S.services,f.elements.serviceId.value),price=old&&old.serviceId===srv?.id?old.price:srv?.price||0;
 const value=Number(f.elements.discountValue.value),a={price,discount:on&&value>0?{type:f.elements.discountType.value,value}:undefined};
 certInfo(f,a);
 f.querySelector('#to-pay').innerHTML=C.due(a)<0||a.discount?.type==='pct'&&value>100?'Знижка більша за суму.':'До сплати: <strong>'+fmt(C.due(a))+'</strong>';
}
// Вибір клієнта й поля нової картки: спільні для запису та «Передзвонити».
function clientFields(f){
 clientPicker(f);
 const inf=f.querySelector('#new-client-fields'), newClient=f.elements.clientId.value==='__new';
 inf.hidden=!newClient; inf.style.display=newClient?'grid':'none';
}
function bookingFields(f,old){
 toPay(f,old);
 repeatInfo(f);
 clientFields(f);
 const srv=find(S.services,f.elements.serviceId.value);
 f.querySelector('#service-pics').innerHTML=S.services.filter(x=>x.image).map(x=>'<button type="button" class="svc-pick" data-act="pick-service" data-id="'+esc(x.id)+'" aria-pressed="'+(x===srv)+'">'+thumb(x)+'<span>'+esc(x.name)+'</span></button>').join('');
 const validStaff=x=>srv?.staffIds.includes(x.id)||(old?.serviceId===srv?.id&&old?.staffId===x.id);
 const m=f.elements.staffId, prev=m.value;
 const list=[...masters()].filter(x=>ownCard(x.id)&&validStaff(x)&&(!x.left&&!x.hidden||x.id===old?.staffId)).sort(byPriority);
 m.innerHTML=opt('',anyMaster,'')+list.map(x=>opt(x.id,x.name,prev)).join('');
 // Until the user asks for "any", the first master by priority is chosen.
 if(!m.value&&!f.dataset.any&&list.length)m.value=list[0].id;
 const d=f.elements.date.value, dur=old&&old.serviceId===srv?.id?old.duration:srv?.duration;
 // Free times of the chosen master, or of everyone: each time goes to the first free master by priority.
 const base=old?{...S,bookings:S.bookings.filter(a=>a.id!==old.id)}:S,times=new Map();
 if(dur&&C.dateOK(d))for(const x of m.value?list.filter(y=>y.id===m.value):list)for(const n of C.free(base,x.id,d,dur))if(!times.has(n))times.set(n,x);
 const at=C.min(f.elements.start.value||'00:00'),slots=[...times].sort((x,y)=>Math.abs(x[0]-at)-Math.abs(y[0]-at)||x[0]-y[0]).slice(0,12).sort((x,y)=>x[0]-y[0]);
 const free=x=>C.why(base,{staffId:x.id,date:d,start:at,duration:dur});
 let why='';
 if(dur&&C.dateOK(d)&&C.occupies({status:f.elements.status.value})&&!Number.isNaN(at)){const x=m.value&&find(S.staff,m.value);why=x?free(x):list.some(y=>!free(y))?'':'немає вільного майстра'}
 f.querySelector('#slot-why').textContent=why?'Час '+C.time(at)+' недоступний: '+why+'.':'';
 f.querySelector('#slot-hints').innerHTML=slots.length?'<span class="muted">Вільний час:</span>'+slots.map(([n,x])=>b(C.time(n)+(m.value?'':' · '+x.name.split(' ')[0]),'use-time',C.time(n)+'|'+(m.value?'':x.id),'tiny')).join(''):'<span class="muted">Вільного часу на цю дату немає.</span>';
}
forms['book']=(fd,next,id)=>{
  bookNote='';
  const serviceId=fd.get('serviceId'),srv=find(next.services,serviceId),old=find(next.bookings,id);
  let staffId=fd.get('staffId');const date=fd.get('date'),start=C.min(fd.get('start')),stat=fd.get('status');
  let clientId=fd.get('clientId');if(!clientId)throw Error('Виберіть наявного клієнта або створіть нового.');
  if(clientId==='__new'){const c={id:C.id(),...cleanClient(next,fd.get('inlineName'),fd.get('inlinePhone'))};next.clients.push(c);clientId=c.id}
  if(!srv)throw Error('Виберіть послугу.');
  if(!staffId&&old)throw Error('Виберіть майстра.');
  if(!staffId){
   const free=next.staff.filter(m=>C.bookable(m)&&!m.left&&!m.hidden&&ownCard(m.id)&&srv.staffIds.includes(m.id)).sort(byPriority).find(m=>!C.slotProblem(next,{staffId:m.id,date,start,duration:srv.duration}));
   if(!free)throw Error('На цей час немає вільного майстра.');
   staffId=free.id;
  }
  if(!srv.staffIds.includes(staffId)&&!(old?.staffId===staffId&&old?.serviceId===serviceId))throw Error('Майстер не виконує цю послугу.');
  if(!old&&!C.active({status:stat}))throw Error('Новий запис має бути запланованим або підтвердженим.');
  const snap=old?.serviceId===serviceId?old:{duration:srv.duration,serviceName:srv.name,price:srv.price};
  const v={id:id||C.id(),clientId,staffId,serviceId,date,start,status:stat,duration:snap.duration,serviceName:snap.serviceName,price:snap.price},note=String(fd.get('note')||'').trim();if(note)v.note=note;
  if(fd.get('pay'))v.pay=fd.get('pay');
  if(fd.get('hasDiscount')){
   v.discount={type:fd.get('discountType'),value:Number(fd.get('discountValue'))};
   if(!(v.discount.value>0))throw Error('Вкажіть розмір знижки.');
   if(C.due(v)<0||v.discount.type==='pct'&&v.discount.value>100)throw Error('Знижка не може перевищувати суму.');
  }
  const shifted=!old||old.date!==date||old.start!==start||old.staffId!==staffId||old.serviceId!==serviceId;
  if(C.occupies(v)&&(shifted||!C.occupies(old))){const p=C.slotProblem(next,v);if(p)throw Error(p)}
  // Без права на сертифікати форма не має полів: наявне списання лишається, як було.
  const box=fd.has('certCode'),code=String(fd.get('certCode')||'').trim(),sum=fd.get('certSum');
  if(box){
   if(v.pay==='cert'&&stat==='done'&&!code&&!(old?.pay==='cert'&&old.status==='done'&&old.certSum===undefined))throw Error('Введіть код сертифіката.');
   if(code&&sum)v.certSum=Number(sum);
   const p=C.certApply(next,v,code);if(p)throw Error(p);
  }else if(old?.certSum!==undefined&&v.pay==='cert'&&stat==='done')v.certSum=old.certSum;
  // Запис із заявки закриває її й лишається позначеним як онлайн.
  const request=!old&&next.tasks?.find(x=>x.id===fd.get('requestId')&&x.kind==='request');
  if(request){
   request.done=today();v.online=true;
   const stored=find(next.clients,clientId);
   if(stored.name.trim().toLowerCase()!==request.name.toLowerCase()&&can('clientView'))v.onlineName=request.name;
  }
  if(old){Object.assign(old,v);for(const k of ['note','pay','discount','certSum'])if(!(k in v))delete old[k]}else next.bookings.push(v);
  if(!old&&next.recurring&&fd.get('repeat')){
   const dates=seriesOf(date,fd.get('repeatEvery'),fd.get('repeatUnit'),fd.get('repeatCount'));if(!dates)throw Error('Перевірте інтервал і кількість повторів.');
   v.series=C.id();
   // Копія всього запису, крім оплати; зайнятий чи неробочий час серію не зупиняє.
   const {pay,certSum,...base}=v,rest=dates.slice(1).map(d=>({...base,id:C.id(),date:d,status:'booked'}));
   next.bookings.push(...rest);
   const bad=rest.filter(a=>C.slotProblem(next,a)).length;
   bookNote='Створено записів: '+dates.length+(bad?', неузгоджених: '+bad:'')+'.';
  }
  picked=date;
 };
Object.assign(actions,{
 'new-book':()=>bookingDialog(),
 'slot':v=>{const [m,n]=v.split('|');bookingDialog(null,m,Number(n))},
 'edit-book':v=>bookingView(find(S.bookings,v)),
 'change-book':v=>bookingDialog(find(S.bookings,v)),
 'cancel-book':v=>{
  const a=find(S.bookings,v),rest=a.series?S.bookings.filter(x=>x.series===a.series&&x.date>a.date&&C.active(x)&&ownCard(x.staffId)):[];
  if(!rest.length)return cancelBooks([v]);
  openDialog('Скасувати запис','<p>Скасувати лише цей запис чи всі наступні в серії?</p><div class="form-actions">'+b('Назад','edit-book',v)+b('Лише цей','cancel-one',v,'danger')+b('Цей і наступні: '+(rest.length+1),'cancel-series',v,'danger')+'</div>');
 },
 'cancel-one':v=>cancelBooks([v]),
 'cancel-series':v=>{const a=find(S.bookings,v);return cancelBooks(S.bookings.filter(x=>x.series===a.series&&x.date>=a.date&&C.active(x)&&ownCard(x.staffId)).map(x=>x.id))},
 'draft-clear':()=>{localStorage.removeItem(DRAFT);bookingDialog(...reopen)},
 'undo':async()=>{
  $('#toast').textContent='';
  const done=await runUndo();render();
  if(dlg.open&&db.querySelector('.call-list'))callList();
  if(done)notify('Повернено.');
 },
 'set-status':async v=>{const [id,st]=v.split('|'),n=clone(S),x=find(n.bookings,id);if(!QUICK.some(([k])=>k===st)||!C.active(x))return;x.status=st;const toast=await saveUndoable(n,[['bookings',id]],C.statuses[st]+'.');dlg.close();render();toast()},
 'move-start':v=>{moving={id:v};dlg.close();render()},
 'move-stop':()=>{moving=pending=null;dlg.close();render()},
 'move-other':()=>{moving={id:pending.other,first:pending.first};dlg.close();render()},
 'move-swap':()=>confirmMove(pending.swap),
 'move-save':async()=>{
  const p=C.moveProblem(S,pending);if(p)throw Error(p);
  const n=clone(S);for(const {id,staffId,date,start} of pending)Object.assign(find(n.bookings,id),{staffId,date,start});
  const toast=await saveUndoable(n,pending.map(v=>['bookings',v.id]),'Запис перенесено.');
  picked=pending[0].date;moving=pending=null;dlg.close();render();toast();
 },
 'pick-client':v=>{
  const f=db.querySelector('form'),q=f.elements.clientSearch.value.trim();
  // What was searched for starts the new card.
  if(v==='__new'&&q)f.elements[/^[\d\s()+-]+$/.test(q)?'inlinePhone':'inlineName'].value=q;
  chooseClient(f,v);
  (v==='__new'?f.elements[f.elements.inlineName.value?'inlinePhone':'inlineName']:v?f.elements.serviceId||f.elements.reason:f.elements.clientSearch).focus();
 },
 'free-window':freeDialog,
 'pick-service':v=>{const x=db.querySelector('[name=serviceId]');x.value=v;x.dispatchEvent(new Event('change',{bubbles:true}));db.querySelector('.svc-pick[aria-pressed=true]')?.focus()},
 'free-book':v=>{const [date,n,m]=v.split('|'),serviceId=db.querySelector('[name=freeService]').value;bookingDialog(null,m,Number(n),{date,serviceId})},
 'form-free':()=>{const f=db.querySelector('form');f.querySelector('#form-free').innerHTML=freeButtons(f.elements.serviceId.value,f.dataset.own?f.elements.staffId.value:'',f.elements.date.value||today(),'free-pick')},
 'free-pick':v=>{
  const f=db.querySelector('form'),[date,n,m]=v.split('|');
  f.elements.date.value=date;f.elements.start.value=C.time(Number(n));f.dataset.timed='1';f.dataset.any='';
  bookingFields(f,find(S.bookings,f.dataset.id));f.elements.staffId.value=m;bookingFields(f,find(S.bookings,f.dataset.id));f.querySelector('#form-free').innerHTML='';
 },
 'use-visit':v=>useVisit(db.querySelector('form'),find(S.bookings,v),false),
 'book-again':v=>{
  const a=find(S.bookings,v);if(!a||!can('bookEdit'))return;
  bookingDialog(null,'',null,{date:picked<today()?today():picked});
  const f=db.querySelector('form');if(!f?.elements.clientId)return;
  f.elements.clientId.value=a.clientId;useVisit(f,a,false);
 },
 'use-time':v=>{
  const f=db.querySelector('form'),[t,id]=v.split('|');f.elements.start.value=t;f.dataset.timed='1';
  if(id){f.dataset.any='';f.elements.staffId.value=id;bookingFields(f,find(S.bookings,f.dataset.id))}
 }
});
document.addEventListener('change',e=>{
 const f=e.target.closest('[data-form=book]');
 if(f&&e.target.name==='staffId')f.dataset.any=e.target.value?'':'1';
 if(f&&['serviceId','staffId'].includes(e.target.name))f.dataset.touched='1';
 if(f&&e.target.name==='staffId')f.dataset.own=e.target.value?'1':'';
 if(f&&['serviceId','staffId','date'].includes(e.target.name))f.querySelector('#form-free').innerHTML='';
 if(f&&e.target.name==='start')f.dataset.timed='1';
 if(f&&['clientId','serviceId','staffId','date','start','status','hasDiscount','discountType','pay','certCode','certSum','repeat','repeatEvery','repeatUnit','repeatCount'].includes(e.target.name))bookingFields(f,find(S.bookings,f.dataset.id));
});
document.addEventListener('change',e=>{if(['freeService','freeStaff'].includes(e.target.name))freeList()});
document.addEventListener('input',e=>{if(['repeatEvery','repeatCount'].includes(e.target.name))repeatInfo(e.target.form);if(['discountValue','certCode','certSum'].includes(e.target.name))toPay(e.target.form,find(S.bookings,e.target.form.dataset.id));if(e.target.name==='clientSearch')clientPicker(e.target.form)});
// Enter in the search takes the first match instead of submitting the booking.
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.name==='clientSearch'){e.preventDefault();e.target.form.querySelector('#client-found button')?.click()}});

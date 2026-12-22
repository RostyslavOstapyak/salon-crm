'use strict';
const fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{pathToFileURL}=require('url');
let WebSocket=globalThis.WebSocket; if(!WebSocket)WebSocket=require('internal/deps/undici/undici').WebSocket;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'salon-crm-qa-'));
const chrome=process.env.SALON_CHROME||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const entry=pathToFileURL(path.join(process.cwd(),'index.html')).href;
const child=spawn(chrome,['--headless=new','--disable-background-networking','--disable-extensions','--no-first-run','--remote-debugging-port=0','--user-data-dir='+dir,'about:blank'],{stdio:'ignore',windowsHide:true});
const delay=t=>new Promise(r=>setTimeout(r,t));
const poll=async(f)=>{for(let i=0;i<100;i++){try{const v=await f();if(v)return v}catch{}await delay(65)}throw Error('Timeout waiting for Chrome')};
(async()=>{
const port=await poll(()=>fs.readFileSync(path.join(dir,'DevToolsActivePort'),'utf8').split('\n')[0]);
const tabs=await poll(async()=>(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'));
const ws=new WebSocket(tabs.webSocketDebuggerUrl), pending=new Map(),exceptions=[];let seq=0;
await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej});
ws.onmessage=e=>{const o=JSON.parse(e.data);if(o.method==='Runtime.exceptionThrown')exceptions.push(o.params.exceptionDetails.text);const p=pending.get(o.id);if(p){pending.delete(o.id);if(o.error)p.reject(Error(o.error.message));else p.resolve(o.result)}};
function call(method,params={}){return new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));const timer=setTimeout(()=>{if(pending.delete(id))reject(Error('Timeout: '+method))},5000);timer.unref()})}
async function evaluate(expression){const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value}
await call('Runtime.enable');await call('Page.enable');
await call('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
await call('Page.navigate',{url:entry});
await poll(()=>evaluate('typeof S!=="undefined"&&!!document.querySelector("h1")'));
const records=await evaluate('('+ (async function(){
 const out=[]; const ok=(b,n)=>{if(!b)throw Error(n);out.push(n)};
 const wait=()=>new Promise(r=>setTimeout(r,40));
 const Q=s=>document.querySelector(s); const click=(a,id)=>{const v=Array.from(document.querySelectorAll('[data-act='+a+']')).find(x=>id===undefined||x.dataset.id===id);if(!v)throw Error('Missing '+a+': '+id);v.click()};
 const set=(n,v)=>{const x=Q('dialog [name='+n+']');if(!x)throw Error(n);x.value=v;x.dispatchEvent(new Event('change',{bubbles:true}));};
 const submit=()=>Q('dialog form').requestSubmit();
 const nav=async v=>{Q('[data-nav='+v+']').click();await wait()};
 const date=picked, originalLength=S.bookings.length;
 ok(Q('h1').textContent==='Календар'&&S.demo&&Q('.calendar-grid').children.length===8,'Actual index loads with 3 staff and calendar');
 ok(C.valid(S)&&S.bookings.every(a=>!C.slotProblem(S,a)),'Demo data consistent with business rules');
 ok([1,2,5,11,12,21,22,25,111].map(n=>C.plural(n,['запис','записи','записів'])).join()==='1 запис,2 записи,5 записів,11 записів,12 записів,21 запис,22 записи,25 записів,111 записів'&&!document.querySelector('nav [data-nav] span:not(:has(svg))'),'Ukrainian plural forms and one SVG icon set');
 {click('new-book');const type=v=>{const x=Q('dialog [name=clientSearch]');x.value=v;x.dispatchEvent(new Event('input',{bubbles:true}))},found=()=>Array.from(document.querySelectorAll('#client-found [data-act=pick-client]')).map(x=>x.dataset.id).join();
 type('олег');ok(found()==='n2,__new','Client is found by name');type('00 00 03');ok(found()==='n3,__new','Client is found by phone');
 click('pick-client','n3');ok(Q('dialog [name=clientId]').value==='n3'&&Q('dialog [name=clientSearch]').hidden&&Q('#client-found').textContent.includes('Ірина'),'Found client is chosen');
 click('pick-client','');type('099 123 45 67');click('pick-client','__new');ok(Q('dialog [name=inlinePhone]').value==='099 123 45 67'&&!Q('#new-client-fields').hidden,'Searched number starts the new client');
 ok(!Array.from(document.querySelectorAll('dialog button')).some(x=>x.textContent==='Назад'),'Dialog has no second close button');click('close')}
 {const keep=clone(S),n=clone(S),cnt=id=>S.bookings.filter(a=>a.serviceId===id).length,top=S.services.slice().sort((x,y)=>cnt(y.id)-cnt(x.id))[0].id;
 find(n.staff,'ol').priority=1;save(n);click('new-book');
 ok(Q('dialog [name=serviceId]').value===top&&(top!=='classic'&&top!=='relax'||Q('dialog [name=staffId]').value==='ol'),'New booking starts with the most booked service and the priority master');
 set('serviceId','classic');ok(Q('dialog [name=staffId]').value==='ol','Priority master is chosen after the service changes');
 set('staffId','');ok(Q('dialog [name=staffId]').value===''&&Q('#slot-hints').textContent.includes('·')&&!C.valid({...S,staff:S.staff.map(m=>m.id==='ol'?{...m,priority:0}:m)}),'Any master shows free times of everyone; bad priority is rejected');
 click('close');save(keep)}
 {const keep=clone(S),n=clone(S);find(n.staff,'ol').hidden=true;save(n);click('new-book');ok(!Array.from(document.querySelectorAll('dialog [name=staffId] option')).some(o=>o.value==='ol'),'Hidden master is not offered in a new booking');click('close');render();ok(!document.querySelector('[data-col=ol]')&&!Array.from(document.querySelectorAll('[name=staffFilter] option')).some(o=>o.value==='ol'),'Hidden master has no column or filter item');ok(!C.valid({...S,staff:S.staff.map(m=>m.id==='ol'?{...m,hidden:false}:m)}),'Bad hidden flag is rejected');save(keep)}
 click('new-book');set('clientId','__new');set('inlineName','QA Клієнт');set('inlinePhone','099 000 56 71');set('serviceId','classic');set('staffId','ma');set('start','09:00');submit();
 const visit=S.bookings.find(x=>x.date===date&&x.start===540&&x.staffId==='ma');
 ok(visit&&S.bookings.length===originalLength+1&&!Q('#dialog').open,'Create new client and booking from calendar');
 ok(S.clients.some(x=>x.id===visit.clientId&&x.name==='QA Клієнт')&&Q('[data-id="'+visit.id+'"]'),'Client and visible calendar card persisted');
 click('new-book');set('clientId','n1');set('staffId','ma');set('start','09:30');submit();
 ok(Q('dialog .error').textContent.includes('вже є запис')&&S.bookings.length===originalLength+1,'Double booking rejected');
 set('start','12:30');submit();ok(Q('dialog .error').textContent.includes('перервою'),'Break intersection rejected');
 set('start','18:30');submit();ok(Q('dialog .error').textContent.includes('салону'),'Closing-hour intersection rejected');
 set('start','17:30');submit();ok(Q('dialog .error').textContent.includes('зміну'),'Shift end intersection rejected');
 click('close');click('edit-book',visit.id);ok(!Q('#dialog form')&&Q('#dialog').textContent.includes('QA Клієнт')&&Q('#dialog [data-act=cancel-book]'),'Click on a booking opens a read-only view');click('change-book',visit.id);set('start','09:00');submit();ok(!Q('#dialog').open,'Editing does not conflict with same booking');
 {const before=clone(S);click('edit-book',visit.id);click('cancel-book',visit.id);await wait();ok(S.bookings.find(x=>x.id===visit.id).status==='cancelled','Cancel button in the booking view works without a server');save(before);render()}
 {const before=clone(S);click('edit-book',visit.id);click('cancel-book',visit.id);await wait();ok(Q('#toast [data-act=undo-cancel]'),'Cancel shows an undo toast');click('undo-cancel',visit.id+'|'+before.bookings.find(x=>x.id===visit.id).status);await wait();ok(S.bookings.find(x=>x.id===visit.id).status===before.bookings.find(x=>x.id===visit.id).status,'Undo restores the status');save(before);render()}
 {const n=clone(S);n.clients.push({id:'nn',name:'',phone:'099 777 00 11'});ok(C.valid(n),'Client without a name but with a phone is valid');n.clients[n.clients.length-1].phone='';ok(!C.valid(n),'Client without name and phone is invalid');n.clients[n.clients.length-1].name='Лише ім’я';n.clients.push({id:'n2x',name:'Ще одне',phone:''});ok(C.valid(n),'Clients with a name only are valid and not duplicates')}
{const before=clone(S);save(Object.assign(clone(S),{bookings:S.bookings.map(x=>x.id===visit.id?{...x,status:'booked'}:x)}));render();click('edit-book',visit.id);ok(Q('#dialog [data-act=set-status][data-id="'+visit.id+'|confirmed"]')&&Q('#dialog [data-act=set-status][data-id="'+visit.id+'|noshow"]'),'Booked view offers quick statuses');click('set-status',visit.id+'|confirmed');await wait();ok(S.bookings.find(x=>x.id===visit.id).status==='confirmed'&&!Q('#dialog').open,'Quick status confirms in one tap');click('edit-book',visit.id);ok(!Q('#dialog [data-id$="|confirmed"]')&&Q('#dialog [data-id$="|done"]'),'Confirmed view hides Confirm');click('set-status',visit.id+'|done');await wait();ok(S.bookings.find(x=>x.id===visit.id).status==='done','Quick status marks done');click('edit-book',visit.id);ok(!Q('#dialog [data-act=set-status]'),'Done view has no quick statuses');save(before);render()}
 click('edit-book',visit.id);click('change-book',visit.id);set('start','15:00');submit();ok(S.bookings.find(x=>x.id===visit.id).start===900,'Reschedule updates existing booking');
 click('edit-book',visit.id);click('change-book',visit.id);set('status','cancelled');submit();ok(!C.slotProblem(S,{date,staffId:'ma',start:900,duration:60})&&Q('.badge.cancelled'),'Cancelled visit frees slot and remains in history');
 {const before=clone(S),at=id=>S.bookings.find(x=>x.id===id).start,start=id=>{click('edit-book',id);click('move-start',id)};
 start('a0');click('slot','ma|840');ok(at('a0')===600&&Q('#dialog [data-act=move-save]'),'Move waits for confirmation');click('move-stop');ok(at('a0')===600&&!Q('.move-bar'),'Cancelled move changes nothing');
 start('a0');click('slot','ma|840');click('move-save');await wait();ok(at('a0')===840,'Booking moves to a free time');save(clone(before));render();
 start('a0');click('edit-book','a1');click('move-swap');click('move-save');await wait();ok(at('a0')===690&&at('a1')===600,'Occupied time: two bookings swap places');save(clone(before));render();
 start('a0');click('edit-book','a1');click('move-other');click('slot','ma|840');ok(at('a0')===600&&at('a1')===690,'Both places are confirmed together');click('move-save');await wait();ok(at('a0')===690&&at('a1')===840,'Occupied time: the other booking moves elsewhere');save(clone(before));render();
 const dt=new DataTransfer(),card=Q('.appt[data-id=a0]'),track=Q('.staff-track[data-m=ma]'),grid=Q('.calendar-grid'),r=track.getBoundingClientRect(),y=r.top+(840-grid.dataset.from)/grid.dataset.minutes*r.height;
 const fire=(el,type,clientY)=>el.dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer:dt,clientY}));
 fire(card,'dragstart',card.getBoundingClientRect().top);fire(track,'drop',y);click('move-save');await wait();ok(at('a0')===840,'Dragging a booking with the mouse moves it');
 {const v=clone(before),srv=v.services.find(x=>x.id===v.bookings.find(x=>x.id==='a0').serviceId);srv.staffIds=srv.staffIds.filter(x=>x!=='ol');save(v);render();
 const col=id=>Q('.staff-track[data-m='+id+']').classList,lit=()=>col('ma').contains('drop-ok')&&col('ol').contains('drop-no')&&Q('[data-col=ol]').classList.contains('drop-no'),clean=()=>!Q('.drop-ok,.drop-no');
 ok(clean(),'No columns are marked outside a move');start('a0');ok(lit(),'Move mode lights suitable masters and dims the rest');click('move-stop');ok(clean(),'Cancelled move removes the marks');
 const d=new DataTransfer(),ev=(type)=>Q('.appt[data-id=a0]').dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer:d}));ev('dragstart');await wait();ok(lit(),'Dragging marks the columns');ev('dragend');ok(clean(),'Drag end removes the marks');save(clone(before));render();}
 {const t=clone(before);t.bookings.push({id:'cl1',date,clientId:'n1',staffId:'ma',serviceId:'classic',start:1000,status:'booked',duration:30,serviceName:'Класика',price:100});save(t);render();ok(!Q('.cal-info').textContent.includes('Зайнято')&&!Q('.staff-head .load'),'Calendar shows no load percent');click('call-list');ok(Q('#dialog .call-list').textContent.includes('Треба')||Q('#dialog .call-list [data-act=confirm-book][data-id=cl1]'),'Call list opens with the booked visit');click('confirm-book','cl1');await wait();ok(S.bookings.find(x=>x.id==='cl1').status==='confirmed','Confirm button sets status Підтверджено');click('close');save(before);render();}
 const gone=clone(before);gone.staff.find(x=>x.id==='iv').left=C.add(date,-1);gone.bookings=gone.bookings.filter(a=>a.staffId!=='iv'||a.date<date);save(gone);render();
 ok(!Q('.staff-track[data-m=iv]')&&!Q('[name=staffFilter] [value=iv]'),'Dismissed master leaves the calendar after the last day');click('new-book');ok(!Q('dialog [name=staffId] [value=iv]'),'Dismissed master is not offered for new bookings');click('close');save(before);render();}
 await nav('staff');Q('.name-pick[data-id=ol]').click();await new Promise(r=>setTimeout(r,200));ok(Q('.staff-item[aria-current]').dataset.id==='ol'&&Q('[data-form=shifts]').dataset.id==='ol','Name in the schedule table picks the employee');click('pick-staff','ma');await new Promise(r=>setTimeout(r,200));ok(Q('[data-form=shifts]').dataset.id==='ma','Employee chip picks the employee');
 const f=Q('[data-form=override]');f.elements.on0.checked=false;f.requestSubmit();await wait();await wait();await wait();
 ok(C.staffShift(S,'ma',date)===null&&C.impacted(S).length>0&&!!Q('.conflicts .conflict')&&Q('.conflicts').textContent.includes('Відкрити запис'),'Schedule edit is saved and reported as a conflict, nothing is moved automatically');
 {const f2=Q('[data-form=override]');f2.elements.on0.checked=true;f2.requestSubmit();await wait();await wait();await wait();}
 ok(C.staffShift(S,'ma',date)!==null&&C.impacted(S).length===0&&!Q('.conflicts'),'Restoring the schedule clears the conflict');
 const g=Q('[data-form=override]');g.elements.from0.value='09:00';g.elements.to0.value='18:00';g.elements.pauseFrom0.value='13:00';g.elements.pauseTo0.value='14:00';g.requestSubmit();
 ok(Object.hasOwn(S.staff[0].overrides,date)&&Q('#app').textContent.includes('Цей день змінено'),'Date override saved separately from weekly schedule');
 click('clear-special','ma');ok(!Object.hasOwn(S.staff[0].overrides,date),'Removing date override restores weekly schedule');
 {const g2=Q('[data-form=override]');g2.elements.on0.checked=true;g2.elements.from0.value='09:00';g2.elements.to0.value='18:00';g2.elements.pauseFrom0.value='13:00';g2.elements.pauseTo0.value='14:00';g2.requestSubmit();await wait();await wait();}
 {const before=clone(S),prev=C.monthShift(today().slice(0,7),-1),pay=()=>JSON.stringify(C.econ(S,prev).staff.map(x=>[x.id,x.minutes,x.pay])),was=pay();
 const w=Q('[data-form=shifts]');for(let i=0;i<7;i++)w.elements['on'+i].checked=false;w.requestSubmit();await wait();await wait();
 ok(S.staff[0].weekHistory.length===1&&pay()===was,'Changing the weekly schedule keeps last month salaries');
 await nav('settings');const h=Q('[data-form=hours]');for(let i=0;i<7;i++)h.elements['on'+i].checked=false;h.requestSubmit();await wait();await wait();
 ok(S.hoursHistory.length===1&&C.valid(S)&&pay()===was,'Changing salon hours keeps last month salaries');save(before);await nav('staff');render();}
 ok(Q('.tab[aria-selected=true]').dataset.id==='sched'&&Q('.staff-card .staff-title h2').textContent.includes(S.staff[0].name)&&Q('tr.sel .mark').textContent==='▶'&&!Q('[data-form=staff-services]'),'Staff card opens on the schedule tab, row and panel title match');click('staff-tab','pay');ok(Q('.staff-card').textContent.includes('грн за годину')&&!Q('[data-form=shifts]'),'Pay tab shows rate and percent');click('staff-tab','svc');
 const k=Q('[data-form=staff-services]');k.querySelector('[value=relax]').checked=false;k.requestSubmit();ok(!S.services[2].staffIds.includes('ma'),'Services can be assigned from the staff card');
 const k2=Q('[data-form=staff-services]');k2.querySelector('[value=relax]').checked=true;k2.requestSubmit();click('staff-tab','sched');ok(!!Q('[data-form=override]')&&!Q('[data-form=staff-services]'),'Schedule tab returns to shifts');
 {const before=clone(S),prev=C.monthShift(today().slice(0,7),-1),pay=()=>JSON.stringify(C.econ(S,prev).staff.map(x=>[x.id,x.base,x.share,x.pay])),was=pay();
 click('edit-staff','ma');set('rate','500');set('percent','10');submit();await wait();
 ok(S.staff[0].rate===500&&pay()===was,'Changing rate and percent keeps last month salaries');
 await nav('economy');ecoMonth=prev;render();ok(Q('.eco-row[data-id=ma]').textContent.includes('120'),'Last month still shows the old rate');ecoMonth=today().slice(0,7);await nav('staff');save(before);render();}
 await nav('clients');const q=Q('[name=search]');q.value='0990005671';q.dispatchEvent(new Event('input',{bubbles:true}));ok(Q('#client-list').textContent.includes('QA Клієнт')&&!Q('#client-list').textContent.includes('Анна'),'Phone search normalizes digits');
 click('client-card',visit.clientId);ok(Q('dialog').textContent.includes('Скасовано'),'Client card shows cancelled visit');ok(Q('dialog').textContent.includes('Наступний візит')&&Q('dialog').textContent.includes('Останній візит')&&Q('dialog [data-act=client-book]'),'Client card has visits summary and book button');click('client-book',visit.clientId);ok(Q('dialog [name=clientId]').value===visit.clientId,'Book button preselects client');
 click('close');click('new-client');set('name','Дубль');set('phone','+38 (099) 000-56-71');submit();ok(Q('dialog .error').textContent.includes('вже є'),'Duplicate customer phone rejected');
 click('close');
 {const w=()=>new Promise(r=>setTimeout(r,60)),id=visit.clientId,n0=S.bookings.filter(x=>x.clientId===id&&x.status!=='cancelled').length;window.confirm=()=>true;
  ok(Q('#client-list [data-id="'+id+'"] .sub').textContent.includes('Візитів: '+n0)&&n0<S.bookings.filter(x=>x.clientId===id).length,'Client visit count skips cancelled');
  click('client-card',id);ok(Q('dialog .client-stats').textContent.includes('Візитів'+n0)&&!Q('dialog [data-act=delete-client]'),'Card shows visits and no delete while bookings exist');
  click('archive-client',id);await w();ok(S.clients.find(x=>x.id===id).archived&&!Q('#client-list [data-id="'+id+'"]'),'Archived client leaves the list');
  const type_=v=>{const x=Q('[name=search]');x.value=v;x.dispatchEvent(new Event('input',{bubbles:true}))};type_('QA Клієнт');ok(!Q('#client-list [data-id="'+id+'"]'),'Archived client is not found by search');type_('');
  bookingDialog();{const x=Q('dialog [name=clientSearch]');x.value='QA Клієнт';x.dispatchEvent(new Event('input',{bubbles:true}));ok(!Q('#client-found [data-id="'+id+'"]'),'Archived client is not offered in new booking');}click('close');
  const f=Q('[name=archView]');f.value='1';f.dispatchEvent(new Event('input',{bubbles:true}));ok(Q('#client-list [data-id="'+id+'"]'),'Archive filter shows archived client');
  click('client-card',id);ok(S.bookings.some(x=>x.clientId===id)&&Q('dialog').textContent.includes('Історія візитів'),'History survives archiving');click('archive-client',id);await w();ok(!S.clients.find(x=>x.id===id).archived,'Client restored from archive');
  {const g=Q('[name=archView]');g.value='';g.dispatchEvent(new Event('input',{bubbles:true}))}
  click('new-client');set('name','Без записів');set('phone','099 111 22 33');submit();await w();const e=S.clients.find(x=>x.name==='Без записів');
  click('client-card',e.id);click('delete-client',e.id);await w();ok(!S.clients.some(x=>x.id===e.id),'Client without bookings deleted for good');
  ok(!C.valid({...clone(S),clients:S.clients.map(x=>x.id===id?{...x,archived:false}:x)}),'Core rejects non-true archived flag');}
 await nav('services');
 {const s=Q('[name=service-search]');s.value='немає такої';s.dispatchEvent(new Event('input',{bubbles:true}));ok(!Q('#service-list tbody')&&Q('#service-list').textContent.includes('не знайдено'),'Service search filters the list');s.value='';s.dispatchEvent(new Event('input',{bubbles:true}));}
 Q('[data-id=classic] .row-name').click();ok(Q('dialog [name=duration]'),'Service name button opens editing from the keyboard');click('close');click('edit-service','classic');set('duration','75');submit();ok(S.services[0].duration===75&&S.bookings.find(x=>x.id===visit.id).duration===60,'Catalogue duration changes do not alter existing booking');
 const z=C.loadFor(S,'ma',date);ok(z.cap===480&&z.used===105&&z.percent===22,'Utilization excludes break/cancelled minutes and rounds correctly');
 const stored=JSON.parse(localStorage.getItem(KEY));ok(stored.bookings.find(x=>x.id===visit.id)?.status==='cancelled'&&C.valid(stored),'Saved state is valid after all operations');
 return out;
}).toString()+')()');
await call('Page.reload',{ignoreCache:true});
await poll(()=>evaluate('typeof S!=="undefined"&&S.clients.some(x=>x.name==="QA Клієнт")'));
records.push('Reload retains saved working state');
await call('Emulation.setDeviceMetricsOverride',{width:390,height:810,deviceScaleFactor:1,mobile:true});
await evaluate("location.hash='calendar'");await poll(()=>evaluate("document.querySelector('h1').textContent==='Календар'"));
if(!await evaluate("!!document.querySelector('.calendar-grid').offsetParent&&!!document.querySelector('.hour-track').offsetParent&&!document.querySelector('.mobile-view')&&document.documentElement.scrollWidth<=innerWidth"))throw Error('390px calendar must show the same time grid without page overflow');
if(!await evaluate("picked!==today()||document.querySelectorAll('.staff-track .now-line').length===document.querySelectorAll('.staff-track').length&&!!document.querySelector('.hour-track .now-line span')"))throw Error('current-time line is missing on today');
records.push('390px mobile shows the same time grid as desktop, with the current-time line, without page overflow');
await call('Emulation.setTouchEmulationEnabled',{enabled:true});
const center=sel=>evaluate("(()=>{const e=document.querySelector('"+sel+"');e.scrollIntoView({block:'center',inline:'center'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()");
const tap=async p=>{await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await new Promise(r=>setTimeout(r,300))};
if(!await evaluate("(()=>{const f=document.querySelector('.fab'),r=f.getBoundingClientRect();return r.width>=56&&r.right<=innerWidth&&r.bottom<=innerHeight&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===f})()"))throw Error('390px: floating new-booking button must be visible');
await tap(await center('.fab'));
if(!await evaluate("document.querySelector('#dialog').open"))throw Error('390px: floating button must open the booking form '+await evaluate("JSON.stringify([innerWidth,innerHeight,visualViewport.scale,document.querySelector('.fab').getBoundingClientRect()])"));
await evaluate("dlg.close();picked=C.add(today(),1);for(let i=0;i<7&&!C.venue(S,picked);i++)picked=C.add(picked,1);render()");
const slot=await evaluate("document.querySelector('.cell').dataset.id");
await tap(await center('.cell'));
if(!await evaluate("document.querySelector('#dialog').open&&document.querySelector('#dialog [name=staffId]').value+'|'+document.querySelector('#dialog [name=start]').value==="+JSON.stringify(slot.split('|')[0])+"+'|'+C.time("+slot.split('|')[1]+")&&document.querySelector('#dialog [name=date]').value===picked"))throw Error('390px: tap on empty slot must prefill master, date and time');
await evaluate("dlg.close()");
const from=await center('.cell');
await call('Input.synthesizeScrollGesture',{x:Math.round(from.x),y:Math.round(from.y),yDistance:-150,gestureSourceType:'touch'});
if(await evaluate("document.querySelector('#dialog').open"))throw Error('390px: swipe must not open the booking form');
if(!await evaluate("getComputedStyle(document.querySelector('.calendar-scroll')).scrollSnapType==='x mandatory'"))throw Error('calendar columns must snap');
if(!await evaluate("(()=>{const t=document.querySelector('.staff-track'),m=+document.querySelector('.calendar-grid').dataset.minutes;return Math.abs(t.getBoundingClientRect().height/m*60-76)<1&&document.querySelectorAll('.staff-head').length>1})()"))throw Error('390px: day grid must use 76px per hour with all masters as columns');
await evaluate("picked=S.bookings.find(C.occupies).date;render()");const booked=await evaluate("document.querySelector('.appt').dataset.id");await tap(await center('.appt'));if(!await evaluate("document.querySelector('#dialog').open&&!document.querySelector('#dialog form')&&document.documentElement.scrollWidth<=innerWidth"))throw Error('390px: tap on a booking must open its view');await evaluate("document.querySelector('#dialog [data-act=change-book]').click()");
if(!await evaluate("document.querySelector('#dialog').open&&document.querySelector('#dialog [name=date]').value===S.bookings.find(x=>x.id==="+JSON.stringify(booked)+").date&&document.querySelector('#dialog [name=start]').value===C.time(S.bookings.find(x=>x.id==="+JSON.stringify(booked)+").start)"))throw Error('390px: tap on a booking must open that booking');
await evaluate("dlg.close()");
records.push('390px: floating button, slot tap prefill, swipe does not open the form, column snapping');
await evaluate("location.hash='calendar';render()");
if(!await evaluate("(()=>{const n=document.querySelector('.sidebar'),r=n.getBoundingClientRect(),v=[...n.querySelectorAll('nav>a,nav>button')].filter(x=>x.offsetParent),f=document.querySelector('.fab').getBoundingClientRect();return Math.abs(r.bottom-innerHeight)<1&&v.length>=4&&v.length<=5&&v.at(-1).classList.contains('more-btn')&&f.bottom<=r.top&&!document.querySelector('.brand').offsetParent&&document.documentElement.scrollWidth<=innerWidth})()"))throw Error('390px: bottom menu with up to 5 items, the + button above it');
if(!await evaluate("(()=>{const b=document.querySelector('.calendar-scroll');b.scrollTop=300;const h=document.querySelector('.staff-head').getBoundingClientRect();return b.scrollTop>0&&Math.abs(h.top-b.getBoundingClientRect().top)<2})()"))throw Error('390px: master names must stay on screen while the grid scrolls');
await evaluate("document.querySelector('.more-btn').click()");
if(!await evaluate("!document.querySelector('#more').hidden&&document.querySelectorAll('#more a').length>0"))throw Error('390px: «Ще» must list the remaining sections');
await evaluate("document.querySelector('#more a').click()");await delay(150);
if(!await evaluate("document.querySelector('#more').hidden&&['services','settings'].includes(location.hash.slice(1))"))throw Error('390px: a «Ще» item opens its section and closes the menu');
await evaluate("location.hash='economy';render()");await delay(100);
if(!await evaluate("(()=>{const p=document.querySelector('.eco-pay .eco-row .pay'),c=document.querySelector('.eco-pay .eco-row .paid input');return !!p.offsetParent&&!!c.offsetParent&&document.documentElement.scrollWidth<=innerWidth})()"))throw Error('390px: payouts are cards with the amount and «Віддано», no horizontal scroll');
if(!await evaluate("ecoMonth=C.monthShift(today().slice(0,7),-1);render();document.documentElement.scrollWidth<=innerWidth&&!!document.querySelector('.eco-costs td.num')?.offsetParent"))throw Error('390px: expenses are cards, no horizontal scroll');await evaluate("ecoMonth=today().slice(0,7)");
await evaluate("scrollTo(0,400);location.hash='staff'");await delay(150);
if(!await evaluate("scrollY===0&&[...document.querySelectorAll('.team-week tbody strong')].some(e=>/^\\d{1,2}–\\d{1,2}$/.test(e.textContent.trim()))"))throw Error('390px: a new section opens at the top; team schedule shows «9–19»');
await evaluate("location.hash='calendar';render()");
records.push('390px: bottom menu with «Ще», pinned master names, payout and expense cards, team hours «9–19», new section opens at the top');
for(const [width,height] of [[390,810],[1440,900]])for(const theme of ['light','dark']){
 await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<768});
 await evaluate("document.documentElement.dataset.theme='"+theme+"';location.hash='services';for(let i=0;i<20;i++)S.staff.push({...S.staff[0],id:'ux'+i,name:'Майстер '+i});render()");
 const pinned="(()=>{const b=document.querySelector('#app .btn.pinned'),r=b.getBoundingClientRect();return innerHeight-r.bottom<(innerWidth<=640?100:20)&&r.right<=innerWidth&&r.left>=0&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===b&&document.documentElement.scrollWidth<=innerWidth})()";
 await poll(()=>evaluate("!!document.querySelector('[data-act=new-service]')"));
 if(!await evaluate(pinned))throw Error(width+'px '+theme+': + Послуга must be pinned to the bottom');
 await evaluate("document.querySelector('[data-act=new-service]').click()");
 if(!await evaluate("(()=>{const d=document.querySelector('#dialog'),s=d.querySelector('[name=eligible-search]'),save=d.querySelector('.form-actions .primary'),seen=()=>{const r=save.getBoundingClientRect();return r.bottom<=d.getBoundingClientRect().bottom&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===save},type=v=>{s.value=v;s.dispatchEvent(new Event('input',{bubbles:true}))},shown=()=>[...d.querySelectorAll('.checklist label')].filter(l=>l.offsetParent).length;d.querySelector('[value=ux7]').checked=true;const top=seen();type('майстер 1');const found=shown()===11;type('нема такого');const none=shown()===0&&!d.querySelector('#eligible-none').hidden;const kept=new FormData(save.form).getAll('eligible').includes('ux7');type('');d.scrollTop=d.scrollHeight;return top&&found&&none&&kept&&seen()&&d.scrollWidth<=d.clientWidth})()"))throw Error(width+'px '+theme+': service dialog search or pinned Save');
 if(width<640&&await evaluate("!!document.querySelector('.theme-toggle').offsetParent||getComputedStyle(document.querySelector('.theme-toggle')).display!=='none'"))throw Error('390px: theme toggle must hide under a dialog');
 await evaluate("dlg.close();location.hash='staff';render()");
 await poll(()=>evaluate("!!document.querySelector('[data-act=new-staff]')"));
 if(!await evaluate(pinned))throw Error(width+'px '+theme+': + Співробітник must be pinned to the bottom');
 await evaluate("document.querySelector('[data-act=new-staff]').click()");
 if(await evaluate("getComputedStyle(document.querySelector('#dialog .form-actions')).position==='sticky'"))throw Error('staff dialog buttons must not be pinned');
 await evaluate("dlg.close();location.hash='clients';render()");
 await poll(()=>evaluate("!!document.querySelector('[name=search]')"));
 const toggle="getComputedStyle(document.querySelector('.theme-toggle')).display!=='none'";
 if(!await evaluate(toggle))throw Error('theme toggle must show on a section screen');
 if(await evaluate("document.querySelector('[name=search]').focus(),"+toggle)!==(width>640))throw Error(width+'px: theme toggle during client search');
 await evaluate("document.querySelector('[name=search]').blur();S=JSON.parse(localStorage.getItem(KEY));render()");
}
records.push('Pinned Save, + Послуга, + Співробітник; master search; phone theme toggle only on section screens (390px and 1440px, both themes)');
await call('Emulation.setDeviceMetricsOverride',{width:390,height:810,deviceScaleFactor:1,mobile:true});
await evaluate("window.confirm=()=>true;location.hash='settings'");await delay(100);
await evaluate("(()=>{document.querySelector('[data-act=settings-tab][data-id=clients]').click();const f=document.querySelector('[data-form=client-defs]');f.elements['new-tag'].value='VIP';f.elements['new-field'].value='Алергії';f.requestSubmit()})()");
await poll(()=>evaluate("S.clientTags?.[0]?.name==='VIP'&&S.clientFields[0].name==='Алергії'"));
await evaluate("location.hash='clients'");await delay(100);
await evaluate("(()=>{const c=S.clients.find(x=>x.name==='QA Клієнт');actions['edit-client'](c.id);const f=document.querySelector('dialog form');f.querySelector('[name=tag]').checked=true;f.elements['field-'+S.clientFields[0].id].value='горіхи';f.requestSubmit()})()");
await poll(()=>evaluate("!dlg.open&&document.querySelector('#client-list .tags')?.textContent==='VIP'"));
await evaluate("document.querySelector('[name=tagPick]').click()");
if(!await evaluate("document.querySelectorAll('#client-list button').length===1&&document.querySelector('#client-list').textContent.includes('QA Клієнт')"))throw Error('tag filter');
// CL-07: кілька тегів, «будь-який / усі», видалення тега прибирає його з карток і фільтра.
await evaluate("(()=>{document.querySelector('[name=tagPick]').click();S.clientTags.push({id:'t2',name:'Друзі'});S.clients.push({id:'tg1',name:'Тег Один',phone:'',tags:[S.clientTags[0].id,'t2']},{id:'tg2',name:'Тег Два',phone:'+380501112200',tags:['t2']});render();for(const x of document.querySelectorAll('[name=tagPick]'))x.click()})()");
const names=()=>evaluate("[...document.querySelectorAll('#client-list strong')].map(x=>x.textContent).sort().join()");
if(await names()!=='QA Клієнт,Тег Два,Тег Один')throw Error('any of the tags: '+await names());
await evaluate("(()=>{const s=document.querySelector('[name=tagMode]');s.value='all';s.dispatchEvent(new Event('input',{bubbles:true}))})()");
if(await names()!=='Тег Один')throw Error('all tags: '+await names());
await evaluate("(()=>{location.hash='settings';render();document.querySelector('[name=del-tag-t2]').checked=true;document.querySelector('[data-form=client-defs]').requestSubmit()})()");
await poll(()=>evaluate("S.clientTags.length===1&&S.clients.every(c=>!c.tags?.includes('t2'))&&C.valid(S)"));
await evaluate("location.hash='clients'");await delay(100);
if(!await evaluate("!tagPick.has('t2')&&document.querySelectorAll('[name=tagPick]').length===1"))throw Error('deleted tag must leave the filter');
await evaluate("(()=>{tagPick.clear();tagMode='';S.clients=S.clients.filter(c=>!c.id.startsWith('tg'));render()})()");
for(const width of [390,1440])for(const theme of ['light','dark']){await call('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:width<768});await evaluate("document.documentElement.dataset.theme='"+theme+"';location.hash='clients'");await delay(100);
 for(const open of ["null","document.querySelector('#client-list button').click()","actions['edit-client'](S.clients.find(x=>x.tags?.length).id)"]){await evaluate(open);if(await evaluate("document.documentElement.scrollWidth>innerWidth||dlg.open&&dlg.scrollWidth>dlg.clientWidth"))throw Error(width+'px '+theme+': client tags overflow')}
 if(!await evaluate("dlg.textContent.includes('Алергії')"))throw Error('field in dialog');await evaluate("dlg.close();location.hash='settings'");await delay(100);
 if(await evaluate("document.documentElement.scrollWidth>innerWidth"))throw Error(width+'px '+theme+': client settings overflow')}
records.push('Owner sets client tags and fields; list shows and filters by tag (390px and 1440px, both themes)');
// CL-08, CL-09, CL-10, CL-06.
if(!await evaluate("['050 123-45-67','(050) 123 45 67','380501234567','+38 (050) 123-45-67','+380501234567'].every(x=>C.tel(x)==='+380501234567')&&C.tel('000 000 00 01')==='000 000 00 01'&&C.tel('123 45 67 дім')==='123 45 67 дім'&&C.tel('+48 600 100 200')==='+48600100200'&&C.telShow('+380501234567')==='+380 50 123 45 67'"))throw Error('CL-09 one phone form');
if(!await evaluate("C.phoneHas('+380501234567','45 67')&&C.phoneHas('+380501234567','+38050')&&C.phoneHas('+380501234567','050123')&&!C.phoneHas('+380501234567','Олена 2')&&C.tidy({clients:[{phone:'0501234567'}],staff:[{phone:'67-111-22-33 x'}]}).clients[0].phone==='+380501234567'"))throw Error('CL-09 search by tail and migration');
if(!await evaluate("['123','+!?','  7 7 '].every(x=>C.nameProblem(x))&&['','Ян','Ія','Олена 2'].every(x=>!C.nameProblem(x))&&C.valid({...C.sample(),clients:[...C.sample().clients,{id:'old',name:'123',phone:''}]})"))throw Error('CL-10 name rule, old cards stay valid');
if(!await evaluate("!C.valid({...C.sample(),noShowLimit:0})&&!C.valid({...C.sample(),clients:C.sample().clients.map(c=>({...c,note:'я'.repeat(2001)}))})"))throw Error('CL-06/08 validation');
await evaluate("location.hash='clients'");await delay(100);
await evaluate("(()=>{actions['new-client']();const f=document.querySelector('dialog form'),type=(n,v)=>{const x=f.elements[n];x.value=v;x.dispatchEvent(new Event('input',{bubbles:true}))};type('name','12');type('phone','050 987-65-43');window.seen=[f.querySelector('.field-error').textContent,f.elements.phone.value,f.elements.phone.inputMode];f.requestSubmit()})()");
await delay(100);
if(!await evaluate("seen[0].includes('літеру')&&seen[1]==='0509876543'&&seen[2]==='tel'&&dlg.open&&dlg.querySelector('.error').textContent.includes('літеру')"))throw Error('CL-09/10 form');
await evaluate("(()=>{const f=document.querySelector('dialog form');f.elements.name.value='Нотатка 2';f.elements.note.value='Перший рядок\\nДругий';f.requestSubmit()})()");
await poll(()=>evaluate("!dlg.open&&S.clients.some(c=>c.name==='Нотатка 2'&&c.phone==='+380509876543'&&c.note==='Перший рядок\\nДругий')&&document.querySelector('#client-list').textContent.includes('+380 50 987 65 43')"));
await evaluate("(()=>{actions['new-client']();const f=document.querySelector('dialog form');f.elements.name.value='Дубль';f.elements.phone.value='380509876543';f.requestSubmit()})()");
await delay(100);
if(!await evaluate("dlg.querySelector('.error').textContent.includes('вже є')"))throw Error('CL-09 duplicate after normalization');
await evaluate("(()=>{dlg.close();const c=S.clients.find(x=>x.name==='Нотатка 2'),m=S.bookings[0],v=(id,status)=>({...m,id,clientId:c.id,status,date:'2026-01-0'+id.slice(2)});S.bookings.push(v('ns1','noshow'),v('ns2','done'),v('ns3','cancelled'));render();window.nsId=c.id})()");
const badge=()=>evaluate("(b=>b?b.textContent+'|'+b.title+'|'+b.classList.contains('bad'):'')([...document.querySelectorAll('#client-list button')].find(x=>x.dataset.id===nsId).querySelector('[title^=Неявок]'))");
if(await badge()!=='Неявок: 1|Неявок: 1 з 2 візитів|false')throw Error('CL-06 below the limit: '+await badge());
await evaluate("(()=>{S.bookings.push({...S.bookings.find(a=>a.id==='ns1'),id:'ns4',date:'2026-01-04'});render()})()");
if(await badge()!=='Неявок: 2|Неявок: 2 з 3 візитів|true')throw Error('CL-06 red from the limit: '+await badge());
for(const width of [390,1440])for(const theme of ['light','dark']){await call('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:width<768});await evaluate("document.documentElement.dataset.theme='"+theme+"';render()");
 for(const open of ["actions['client-card'](nsId)","actions['edit-client'](nsId)","actions['edit-book']('ns1')"]){await evaluate(open);if(await evaluate("document.documentElement.scrollWidth>innerWidth||dlg.scrollWidth>dlg.clientWidth"))throw Error(width+'px '+theme+': client note or no-show overflow');
  if(!await evaluate(open.includes('edit-client')?"(f=>f.elements.note===[...f.querySelectorAll('input,textarea')].at(-1)&&f.elements.note.value.includes('Другий'))(dlg.querySelector('form'))":open.includes('client-card')?"dlg.querySelector('.client-note').textContent.includes('Другий')&&dlg.querySelector('.client-note').nextElementSibling===null&&!!dlg.querySelector('.client-stats [title^=Неявок]')":"!!dlg.querySelector('[title^=Неявок]')"))throw Error('CL-06/08 in '+open);await evaluate("dlg.close()")}}
await evaluate("location.hash='settings'");await delay(100);
await evaluate("(()=>{const f=document.querySelector('[data-form=noshow-limit]');f.elements.limit.value='3';f.requestSubmit()})()");
await poll(()=>evaluate("S.noShowLimit===3"));
await evaluate("location.hash='clients'");await delay(100);
if(!(await badge()).endsWith('|false'))throw Error('CL-06 owner limit');
await evaluate("(()=>{S.clients=S.clients.filter(c=>c.id!==nsId);S.bookings=S.bookings.filter(a=>a.clientId!==nsId);delete S.noShowLimit;save(S);render()})()");
records.push('Client note at the bottom, one phone form with digit input and tail search, name must have a letter, no-show badge with owner limit (390px and 1440px, both themes)');
// CL-04: сортування за останнім завершеним візитом і фільтр «не були понад N днів».
await evaluate("tagPick.clear();location.hash='clients'");await delay(100);
await evaluate("(()=>{const d=n=>C.add(today(),-n);S.clients.push({id:'cl4a',name:'Яя Давно',phone:'+380 50 000 00 01'},{id:'cl4b',name:'Аа Нещодавно',phone:'+380 50 000 00 02'});S.bookings.push({id:'cl4x',clientId:'cl4a',status:'done',date:d(90),start:600,duration:30,price:1},{id:'cl4y',clientId:'cl4b',status:'done',date:d(5),start:600,duration:30,price:1},{id:'cl4z',clientId:'cl4b',status:'cancelled',date:d(100),start:600,duration:30,price:1});render()})()");
const setInput=(name,value)=>evaluate("(()=>{const e=document.querySelector('[name="+name+"]');e.value='"+value+"';e.dispatchEvent(new Event('input',{bubbles:true}))})()");
await setInput('clientSort','old');
if(!await evaluate("(t=>t.indexOf('Яя Давно')>=0&&t.indexOf('Яя Давно')<t.indexOf('Аа Нещодавно'))(document.querySelector('#client-list').textContent)"))throw Error('CL-04 sort: oldest last visit first');
await setInput('clientSort','new');
if(!await evaluate("(t=>t.indexOf('Аа Нещодавно')<t.indexOf('Яя Давно'))(document.querySelector('#client-list').textContent)"))throw Error('CL-04 sort: newest last visit first');
await setInput('absent','30');
if(!await evaluate("(t=>t.includes('Яя Давно')&&!t.includes('Аа Нещодавно')&&!t.includes('Без номера'))(document.querySelector('#client-list').textContent)"))throw Error('CL-04 filter: only clients absent over 30 days (cancelled visits do not count)');
await setInput('absent','');await setInput('clientSort','');
await evaluate("S.clients=S.clients.filter(x=>!x.id.startsWith('cl4'));S.bookings=S.bookings.filter(x=>!x.id.startsWith('cl4'));render()");
records.push('Clients: sort by last completed visit and filter «not seen for N days»');
// CL-03 етап 1: вибір клієнтів, розсилка зі збереженням, текст, лічильник, видалення.
await evaluate("tagPick.clear();location.hash='clients';S.clients.push({id:'nophone',name:'Без номера',phone:'123 45 67'});render()");await delay(100);
for(const width of [390,1440])for(const theme of ['light','dark']){await call('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:width<768});await evaluate("document.documentElement.dataset.theme='"+theme+"';document.querySelector('[data-act=mail-mode]').click()");
 if(!await evaluate("document.querySelector('[name=pick][value=nophone]').disabled&&document.querySelector('#client-list').textContent.includes('Немає повного номера')"))throw Error('client without a full number must be marked and not pickable');
 if(await evaluate("document.documentElement.scrollWidth>innerWidth"))throw Error(width+'px '+theme+': mailing mode overflow');
 await evaluate("document.querySelector('[data-act=mail-mode]').click()")}
await evaluate("document.querySelector('[data-act=mail-mode]').click();document.querySelector('[data-act=pick-all]').click()");
if(!await evaluate("!document.querySelector('[data-act=mail-create]').disabled&&document.querySelector('#mail-bar strong').textContent==='Обрано: '+S.clients.filter(Core.mailable).length&&!selIds.has('nophone')"))throw Error('pick-all must select every mailable client');
await evaluate("document.querySelector('[data-act=mail-create]').click()");
await poll(()=>evaluate("dlg.open&&!!document.querySelector('[data-form=mailing]')&&S.mailings?.length===1"));
if(!await evaluate("document.querySelector('#dialog [disabled]').textContent==='Відправити'&&dlg.textContent.includes('Канал розсилки не підключено')"))throw Error('send must be disabled with a reason');
await evaluate("(()=>{const f=document.querySelector('[data-form=mailing]');f.elements.text.value='{ім’я}, знижка 10%';f.elements.text.dispatchEvent(new Event('input',{bubbles:true}))})()");
if(!await evaluate("document.querySelector('#mail-count').textContent.includes('SMS-частин: 1')"))throw Error('counter');
await evaluate("document.querySelector('[data-form=mailing]').requestSubmit()");
await poll(()=>evaluate("!dlg.open&&S.mailings[0].text==='{ім’я}, знижка 10%'"));
await evaluate("document.querySelector('[data-act=mail-tab]').click()");
if(!await evaluate("document.querySelector('[data-act=open-mailing]')!==null"))throw Error('saved mailing must be listed');
await evaluate("window.confirm=()=>true;document.querySelector('[data-act=open-mailing]').click();document.querySelector('[data-act=delete-mailing]').click()");
await poll(()=>evaluate("!S.mailings.length"));
await evaluate("S.clients=S.clients.filter(x=>x.id!=='nophone');document.querySelector('[data-act=mail-tab]').click()");
if(!await evaluate("!Core.valid({...Core.sample(),mailings:[{id:'m',name:'x',date:'2026-01-01',text:'',clientIds:['none']}]})&&Core.smsInfo('а'.repeat(71),[]).parts===2&&Core.smsInfo('a'.repeat(160),[]).parts===1&&Core.smsInfo('{ім’я}',['Олександра Іванівна']).chars===6"))throw Error('mailing validation or sms parts');
await evaluate("location.hash='#certificates'");await poll(()=>evaluate("!!document.querySelector('[data-act=new-cert]')"));
await evaluate("document.querySelector('[data-act=new-cert]').click()");
await evaluate("(()=>{const f=document.querySelector('[data-form=cert]');f.elements.amount.value='500';f.elements.name.value='Анна';f.requestSubmit()})()");
await poll(()=>evaluate("!dlg.open&&S.certificates?.length===1&&/^[A-Z0-9]{3}-[A-Z0-9]{3}$/.test(S.certificates[0].code)"));
await evaluate("document.querySelector('[data-act=open-cert]').click()");
await evaluate("(()=>{const f=document.querySelector('[data-form=cert-use]');f.elements.amount.value='200';f.requestSubmit()})()");
await poll(()=>evaluate("!dlg.open&&Core.certLeft(S.certificates[0])===300"));
await evaluate("document.querySelector('[data-act=open-cert]').click();const q=document.querySelector('[name=amount]');q.removeAttribute('max');q.value='400';document.querySelector('[data-form=cert-use]').requestSubmit()");
await poll(()=>evaluate("dlg.open&&document.querySelector('#dialog .error').textContent.includes('більша за залишок')"));
await evaluate("dlg.close()");
for(const width of [390,1440])for(const theme of ['light','dark']){await call('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:width<768});await evaluate("document.documentElement.dataset.theme='"+theme+"'");
 if(await evaluate("document.documentElement.scrollWidth>innerWidth"))throw Error(width+'px '+theme+': certificates overflow')}
await evaluate("document.querySelector('[name=cert-search]').value='zzz';document.querySelector('[name=cert-search]').dispatchEvent(new Event('input',{bubbles:true}))");
if(!await evaluate("document.querySelector('#cert-list').textContent.includes('не знайдено')&&Core.certStatus({kind:'money',amount:5,uses:[],issued:'2020-01-01',expires:'2020-02-01'})==='expired'&&Core.certStatus({kind:'service',service:'x',closed:true,issued:'2020-01-01',expires:'2099-01-01'})==='used'&&!Core.valid({...Core.sample(),certificates:[{id:'z',code:'ABC-DEF',kind:'money',amount:0,uses:[],issued:'2026-01-01',expires:'2027-01-01'}]})"))throw Error('certificate search or validation');
records.push('CERT-01 (1–2): create with generated code, partial write-off with remainder and overflow error, search, statuses, validation (390px and 1440px, both themes)');
records.push('CL-03: select mode, pick-all by filter, no-phone marked, mailing saved with text and counter, send disabled, delete (390px and 1440px, both themes)');
await evaluate("location.hash='settings'");await delay(100);
await evaluate("(()=>{const f=document.querySelector('[data-form=card-fields]');for(const x of f.querySelectorAll('[name=cf]'))x.checked=true;f.requestSubmit()})()");
await poll(()=>evaluate("S.cardFields?.length===5"));
await evaluate("(()=>{const n=clone(S),a=n.bookings.find(x=>C.occupies(x));a.note='Без олії';save(n);calView='day';picked=a.date;location.hash='calendar';render()})()");await delay(100);
if(!await evaluate("(()=>{const a=S.bookings.find(x=>x.note),c=find(S.clients,a.clientId),t=document.querySelector('.appt[data-id=\"'+a.id+'\"]')?.textContent||'';return t.includes(c.phone)&&t.includes('Без олії')&&t.includes(fmt(a.price))})()"))throw Error('card fields missing on the booking card');
await call('Emulation.setDeviceMetricsOverride',{width:1366,height:800,deviceScaleFactor:1,mobile:false});
for(const theme of ['light','dark']){await evaluate("document.documentElement.dataset.theme='"+theme+"';calView='week';render()");await delay(100);
 if(!await evaluate("(()=>{const g=document.querySelector('.calendar-scroll');return g.scrollWidth<=g.clientWidth+1&&document.querySelectorAll('.day-head').length===7&&(r=>r.getPropertyValue('--band-a').trim()!==r.getPropertyValue('--surface').trim())(getComputedStyle(document.documentElement))})()"))throw Error(theme+': week does not fit 1366px');}
await evaluate("calView='day';document.documentElement.dataset.theme='light';render()");
records.push('Owner chooses booking card fields (phone, price, note shown on the card); week fits 1366px in both themes');
// UX-38, UX-37, RS-11, RS-12, AUTO-01, FREE-01
for(const [width,theme] of [[390,'light'],[390,'dark'],[1440,'light'],[1440,'dark']]){
 await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
 await evaluate('('+(function(theme){
  const ok=(b,n)=>{if(!b)throw Error(theme+' '+innerWidth+': '+n)},Q=s=>document.querySelector(s),Qa=s=>[...document.querySelectorAll(s)];
  const set=(n,v)=>{const x=Q('dialog [name='+n+']');x.value=v;x.dispatchEvent(new Event('change',{bubbles:true}))};
  const keep=clone(S),view=calView,day=picked;document.documentElement.dataset.theme=theme;
  const t=today(),d=C.add(t,7-C.day(t)),n=C.sample(d),past=(id,ago,clientId,staffId,serviceId,status)=>{const v=find(n.services,serviceId);return {id,date:C.add(t,-ago),clientId,staffId,serviceId,start:600,status,duration:v.duration,serviceName:v.name,price:v.price}};
  n.bookings=n.bookings.filter(a=>a.date===d).concat(past('v1',3,'n1','iv','back','done'),past('v2',2,'n2','ma','classic','booked'));
  n.hours=n.hours.map(()=>C.row(540,1140));save(n);filter='all';calView='day';picked=d;location.hash='calendar';render();
  let g=Q('.calendar-grid');ok(g.dataset.from==='540'&&g.dataset.minutes==='600','grid keeps salon hours');
  ok(Q('.cal-band[data-why="Перерва 13:00–14:00"]')&&Q('.cal-band[data-why="Поза зміною"]'),'bands say why');
  Q('.cal-band.pause').click();ok(Q('#toast').textContent.startsWith('Перерва'),'tap on a band explains');
  bookingDialog(null,'ma',780);ok(Q('#slot-why').textContent.includes('перерва 13:00–14:00'),'form explains the break');
  set('start','10:00');ok(Q('#slot-why').textContent.includes('запис 10:00–11:00'),'form explains a busy time');
  set('start','09:00');ok(Q('#slot-why').textContent==='','free time has no reason');dlg.close();
  const m=nowMinutes();picked=t;const narrow=clone(n);narrow.hours[C.day(t)]=m<720?C.row(780,840):C.row(60,120);save(narrow);render();
  g=Q('.calendar-grid');ok(g.dataset.minutes==='60'&&Q('.hour-track .now-line.'+(m<720?'edge-start':'edge-end')),'now line stays on the edge');save(n);
  picked=C.add(t,-3);render();ok(Q('.appt[data-id=v1] .done-tag').textContent==='Завершено'&&!Q('.appt[data-id=v1].past'),'done visit has the tag');
  calView='week';render();ok(Q('.week-appt[data-id=v1] .done-tag'),'week view has the tag');
  calView='day';picked=C.add(t,-2);render();ok(Q('.appt[data-id=v2].open-past')&&!Q('.appt[data-id=v2] .done-tag'),'unclosed past visit looks different');
  picked=d;render();clientCard('n1');Q('dialog [data-act=book-again][data-id=v1]').click();
  const f=()=>Q('dialog form').elements;
  ok(f().clientId.value==='n1'&&f().serviceId.value==='back'&&f().staffId.value==='iv','book again copies service and master');dlg.close();
  const pick=()=>{const x=Q('dialog [name=clientSearch]');x.value='Анна';x.dispatchEvent(new Event('input',{bubbles:true}));Q('[data-act=pick-client][data-id=n1]').click()};
  bookingDialog();pick();ok(f().serviceId.value==='back'&&f().staffId.value==='iv'&&Q('[data-act=use-visit][data-id=v1]'),'last visit is filled in');
  set('serviceId','classic');Q('[data-act=use-visit]').click();ok(f().serviceId.value==='back','quick pick applies a visit');dlg.close();
  bookingDialog(null,'ol',960);pick();ok(f().staffId.value==='ol'&&f().start.value==='16:00','master and time from the grid stay');dlg.close();
  const free=C.nearestFree(n,'back',['ma','iv'],d,600);
  ok(free.length===3&&free.every(x=>x.start>=600&&!C.slotProblem(n,{...x,duration:45}))&&free[0].start<=free[1].start,'three nearest free variants');
  Q('[data-act=free-window]').click();set('freeService','back');const first=Q('[data-act=free-book]'),[date,start,master]=first.dataset.id.split('|');
  ok(Qa('[data-act=free-book]').length===3,'free window lists three');first.click();
  ok(f().date.value===date&&f().start.value===C.time(+start)&&f().staffId.value===master&&f().serviceId.value==='back','tap opens a filled booking');
  Q('[data-act=form-free]').click();Q('[data-act=free-pick]').click();ok(Q('#slot-why').textContent==='','picked variant in the form is free');
  ok(Q('dialog').scrollWidth<=Q('dialog').clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1,'no horizontal overflow');dlg.close();
  calView=view;picked=day;save(keep);render();document.documentElement.dataset.theme='light';
 })+')('+JSON.stringify(theme)+')');
}
records.push('Salon-hour grid, reasons for busy time, done tag, book again, history autofill, nearest free window (390px and 1440px, both themes)');
await call('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
await call('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:dir});
await evaluate("document.querySelector('[data-nav=settings]').click()");
await poll(()=>evaluate("document.querySelector('h1').textContent==='Налаштування'"));
await evaluate("document.querySelector('[data-act=export]').click()");
const backup=await poll(()=>fs.readdirSync(dir).find(x=>/^salon-crm-.*\.json$/.test(x)));
const saved=JSON.parse(fs.readFileSync(path.join(dir,backup),'utf8'));
if(!saved.clients.some(x=>x.name==='QA Клієнт'))throw Error('Export missing saved client');
records.push('JSON export contains the locally saved client');
await evaluate("document.querySelector('[data-act=reset]').click(); document.querySelector('[data-act=reset-confirm]').click()");
await poll(()=>evaluate('!S.demo&&S.clients.length===0&&S.bookings.length===0'));
records.push('Confirmed reset starts with clean data');
await poll(()=>evaluate("document.querySelectorAll('.step').length===4&&document.querySelectorAll('.step.is-done').length===1"));
await evaluate("(()=>{const go=a=>document.querySelector('[data-act='+a+']').click(),f=()=>document.querySelector('dialog form');go('new-staff');f().elements.name.value='Перша Майстриня';f().requestSubmit();go('new-service');f().elements.name.value='Стрижка';f().requestSubmit();go('first-book');const x=f().elements;x.clientId.value='__new';x.clientId.dispatchEvent(new Event('change',{bubbles:true}));x.inlineName.value='Перший Клієнт';x.inlinePhone.value='099 111 22 33';f().requestSubmit()})()");
if(!await evaluate("S.bookings.length===1&&!document.querySelector('.steps')&&!document.querySelector('#dialog').open"))throw Error('First-run steps did not lead to a booking: '+await evaluate("document.querySelector('dialog .error')?.textContent"));
records.push('First-run steps lead a new owner to the first booking');
await evaluate("location.hash='schedule'");await poll(()=>evaluate("document.querySelector('h1').textContent==='Команда'"));
records.push('Old section address opens the new section');
await evaluate("location.hash='economy'");await poll(()=>evaluate("document.querySelector('h1').textContent==='Економіка'&&document.querySelectorAll('.eco-row').length===1"));

await evaluate("(()=>{document.querySelector('[data-act=new-expense]').click();const f=document.querySelector('dialog form');f.elements.amount.value='500';f.requestSubmit()})()");
await poll(()=>evaluate("S.expenses.length===1&&S.expenses[0].amount===500&&document.querySelector('.eco-hero').textContent.includes('500 грн')"));
await evaluate("(()=>{document.querySelector('[data-act=new-expense]').click();const f=document.querySelector('dialog form'),pick=v=>[...f.querySelectorAll('[data-act=exp-cat]')].find(x=>x.dataset.id===v).click();if(f.querySelector('[data-id=Зарплата]'))throw Error('no pay category');pick('__new');f.elements.custom.value='Навчання';f.elements.amount.value='100';f.requestSubmit();document.querySelector('[data-act=new-expense]').click()})()");
await poll(()=>evaluate("S.expenses.length===2&&S.expenses[1].category==='Навчання'&&!!document.querySelector('dialog [data-act=exp-cat][data-id=Навчання]')"));
await evaluate("dlg.close()");
await poll(()=>evaluate("!!document.querySelector('.eco-row')"));
await evaluate("document.querySelector('[data-act=eco-paid]').click()");await poll(()=>evaluate("S.payouts.length===1&&S.payouts[0].month===ecoMonth&&document.querySelector('[data-act=eco-paid]').checked&&!document.querySelector('.eco-detail')"));
await evaluate("document.querySelector('[data-act=eco-paid]').click()");await poll(()=>evaluate("S.payouts.length===0&&!document.querySelector('[data-act=eco-paid]').checked"));
if(!await evaluate("(()=>{const e=(d,o={})=>({id:'r',date:d,category:'Оренда',amount:70,...o}),m=x=>C.econ({...S,expenses:[x]},'2026-02','2026-03-01').expenses;return C.valid({...S,expenses:[e('2026-01-05',{category:'Зарплата'})]})===false&&C.valid({...S,payouts:[{staffId:'none',month:'2026-01'}]})===false&&m(e('2026-01-31',{repeat:true}))[0]?.date==='2026-02-28'&&m(e('2026-01-31')).length===0&&m(e('2026-03-01',{repeat:true})).length===0})()"))throw Error('repeating expenses or paid mark rules');
await evaluate("document.querySelector('.eco-row').click()");
await poll(()=>evaluate("!!document.querySelector('.eco-detail')&&document.querySelector('.eco-toggle').getAttribute('aria-expanded')==='true'"));
if(!await evaluate("(()=>{const b=(d,p)=>({id:d,date:d,status:'done',price:p,staffId:'ma',serviceName:'x',duration:30,clientId:'n1'}),s={...S,bookings:[b('2026-01-05',100),b('2026-01-25',900)],expenses:[]},a=C.econ(s,'2026-01','2026-01-31'),c=C.econ(s,'2026-01','2026-01-10','2026-01-10');return a.revenue===1000&&c.revenue===100&&ecoMonth===today().slice(0,7)&&!document.querySelector('.eco-tab')&&/Залишилось \\(прибуток\\) на/.test(document.querySelector('.eco-hero').textContent)&&document.querySelector('.eco-hero small').textContent.includes('ті самі дні')&&document.querySelector('[data-act=eco-svc]').getAttribute('aria-expanded')==='false'})()"))throw Error('Economy is one screen: current month, remaining profit, same-days comparison, services collapsed');
records.push('Economy: expense is saved, totals update, a master row expands to details');
// ECO-07/ECO-10: у виторг і зарплату йде сума після знижки; підсумки за період.
if(!await evaluate("(()=>{const t=today(),a={id:'d1',date:t,status:'done',price:1000,staffId:S.staff[0].id,serviceName:'x',duration:30,clientId:'n1',discount:{type:'pct',value:15}},s={...S,bookings:[a],expenses:[]},E=C.econ(s,t.slice(0,7),t);return C.due(a)===850&&E.revenue===850&&E.staff.find(x=>x.id===S.staff[0].id).revenue===850&&!C.valid({...S,bookings:[...S.bookings,{...S.bookings[0],id:'bad',discount:{type:'sum',value:1e6}}]})&&[...document.querySelectorAll('.eco-periods strong')].at(-1)?.textContent===fmt(C.econ(S,t.slice(0,7),t,t).revenue)})()"))throw Error('discount is not applied to revenue');
await evaluate("location.hash='calendar'");await poll(()=>evaluate("!!document.querySelector('[data-act=new-book]')"));
await evaluate("(()=>{const n=clone(S);n.bookings[0].price=500;save(n);bookingDialog(S.bookings[0]);const f=db.querySelector('form');f.elements.hasDiscount.click();f.elements.discountValue.value='100';f.elements.pay.value='card';f.elements.discountValue.dispatchEvent(new Event('input',{bubbles:true}))})()");
if(!await evaluate("db.querySelector('#to-pay').textContent.includes(fmt(S.bookings[0].price-100))"))throw Error('amount to pay is not shown');
await evaluate("db.querySelector('form').requestSubmit()");
await poll(()=>evaluate("!dlg.open&&S.bookings[0].discount?.value===100&&S.bookings[0].pay==='card'"));
records.push('Discount and payment method: revenue and pay count the paid amount');
await evaluate("location.hash='calendar'");await poll(()=>evaluate("!!document.querySelector('[data-act=view]')"));
await evaluate("document.querySelector('[data-id=week]').click()");await poll(()=>evaluate("document.querySelectorAll('.week-grid .day-head').length===7"));
await evaluate("document.querySelector('[data-id=agenda]').click()");await poll(()=>evaluate("!!document.querySelector('.agenda [data-act=agenda-day]')"));
await evaluate("(()=>{const n=clone(S);n.bookings.push({...n.bookings[0],id:'agenda-t',date:C.add(today(),1),status:'booked'});save(n);document.querySelector('[data-act=agenda-day]:last-child').click()})()");
await poll(()=>evaluate("picked===C.add(today(),1)&&!!document.querySelector('.agenda [data-act=confirm-day]')"));
await evaluate("window.confirm=()=>true;document.querySelector('[data-act=confirm-day]').click()");
await poll(()=>evaluate("find(S.bookings,'agenda-t').status==='confirmed'&&!document.querySelector('[data-act=confirm-day]')"));
await evaluate("(()=>{const n=clone(S);n.bookings=n.bookings.filter(x=>x.id!=='agenda-t');save(n);render()})()");
await evaluate("document.querySelector('[data-id=team]').click()");await poll(()=>evaluate("document.querySelectorAll('.team-week tbody tr').length>=2"));
await evaluate("document.querySelector('.day-cell').click()");await poll(()=>evaluate("document.querySelector('h1').textContent==='Команда'&&!!document.querySelector('[data-form=override]')"));
records.push('Calendar: week view, team schedule; a schedule cell opens that day for editing');
await evaluate("window.confirm=()=>true; document.querySelector('[data-nav=settings]').click()");
await poll(()=>evaluate("!!document.querySelector('#restore')"));
const {root}=await call('DOM.getDocument');
const {nodeId}=await call('DOM.querySelector',{nodeId:root.nodeId,selector:'#restore'});
await call('DOM.setFileInputFiles',{nodeId,files:[path.join(dir,backup)]});
await poll(()=>evaluate("S.clients.some(x=>x.name==='QA Клієнт')&&S.bookings.some(x=>x.status==='cancelled')"));
if(!await evaluate("S.cardFields?.length===5&&S.bookings.some(x=>x.note)&&S.clientTags[0].name==='VIP'&&S.clients.some(x=>x.tags?.length&&x.fields[S.clientFields[0].id]==='горіхи')"))throw Error('restore loses client tags');
records.push('File-picker restore recovers clients and booking history');

if(exceptions.length)throw Error(exceptions.join('; '));
console.log(records.map((r,i)=>(i+1)+'. '+r).join('\n'));
console.log('PASS '+records.length);
ws.close();
})().catch(e=>{console.error(e.stack);process.exitCode=1}).finally(()=>{child.kill()});

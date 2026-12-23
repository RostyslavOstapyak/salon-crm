'use strict';
// Справи: непідтверджені візити, конфлікти, дзвінки, довільні справи та дні народження.
const canTasks=()=>can('bookEdit')&&!ownOnly();
const callReasons={time:'Хоче час, якого немає',ask:'Уточнити'};
const shortDate=d=>d.slice(8)+'.'+d.slice(5,7);
const telLink=p=>p?' <a href="tel:'+esc(p.replace(/[^\d+]/g,''))+'">'+esc(C.telShow(p))+'</a>':'';
function taskRow(title,phone,reason,lines,buttons,late){
 return '<div class="entry"><div class="entry-data"><strong>'+esc(title)+'</strong>'+telLink(phone)+'<p class="sub"><span class="badge'+(late?' bad':'')+'">'+esc(reason)+'</span> '+lines.filter(Boolean).map(esc).join(' · ')+'</p></div><div class="actions">'+buttons+'</div></div>';
}
// One row per open task: the list and the counter share it.
function taskRows(){
 const t=today(),clientPhone=c=>can('clientView')&&c?.phone||'',done=(v,title)=>b('Готово','task-done',v,'tiny'+(title?' primary':''));
 const manual=(S.tasks||[]).filter(x=>x.kind!=='bday'&&!x.done).sort((a,b)=>a.date.localeCompare(b.date)).map(x=>{
  if(x.kind==='call'){const c=find(S.clients,x.clientId);return taskRow(c?.name||C.telShow(clientPhone(c))||'Клієнт',clientPhone(c),callReasons[x.reason],[x.note,'додано '+shortDate(x.date)],done(x.id,true))}
  if(x.kind==='request')return requestRow(x);
  const late=x.due&&x.due<t;
  return taskRow(x.text,'',late?'Прострочено':'Справа',[x.staffId&&nameOf(S.staff,x.staffId),x.due&&'на '+shortDate(x.due),'додано '+shortDate(x.date)],done(x.id,true),late);
 });
 const births=C.birthdays(S,t).filter(x=>can(x.kind==='client'?'clientView':'teamView')).map(x=>taskRow('День народження: '+(x.person.name||C.telShow(x.person.phone)),x.person.phone,x.date===t?'Сьогодні':'Завтра',[x.kind==='staff'&&'співробітник'],done(x.key,true)));
 const clash=C.impacted(S),ids=new Set(clash.map(a=>a.id));
 const visits=clash.concat(S.bookings.filter(a=>a.status==='booked'&&a.date>=t&&!ids.has(a.id))).sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start).map(a=>{
  const c=find(S.clients,a.clientId),bad=ids.has(a.id);
  return taskRow(c?.name||'—',clientPhone(c),bad?'Конфлікт запису':a.online?'Новий онлайн-запис':'Не підтвердив візит',[bad&&C.reason(S,a),a.serviceName,nameOf(S.staff,a.staffId),dateLabel(a.date)+' · '+C.time(a.start)],(a.status==='booked'?b('Підтверджено','confirm-book',a.id,'tiny'+(bad?'':' primary')):'')+(bad?b('Відкрити запис','edit-book',a.id,'tiny primary'):''),bad);
 });
 const buy=supplyList().filter(x=>x.buy).map(x=>taskRow('Купити: '+x.name,'','Витратники',[x.note],canSupply()?done('sup-'+x.id,true):''));
 return manual.concat(buy,births,visits);
}
// Заявка з сайту: слот не займає, чекає, поки салон запише або закриє.
function requestRow(x){
 const c=can('clientView')&&S.clients.find(c=>C.phone(c.phone)===C.phone(x.phone)),srv=S.services.find(v=>v.id===x.serviceId),m=S.staff.find(v=>v.id===x.staffId);
 const sent=x.at?new Date(x.at):null;
 return taskRow(x.name,can('clientView')?x.phone:'','Заявка з сайту',[c&&c.name.trim().toLowerCase()!==x.name.toLowerCase()&&'у базі: '+c.name,srv?.name||'послуга не вибрана',m&&'майстер: '+m.name,x.want&&'бажана дата '+shortDate(x.want),x.part&&C.dayParts[x.part],x.comment&&'«'+x.comment+'»','надіслано '+(sent?shortDate(C.dateKey(sent))+' о '+C.time(sent.getHours()*60+sent.getMinutes()):shortDate(x.date))],b('Записати','request-book',x.id,'tiny primary')+b('Закрити','task-done',x.id,'tiny'));
}
function bookRequest(id){
 const x=find(S.tasks||[],id);if(!canTasks()||!x||x.done)return;
 const phone=can('clientView')?x.phone:'',c=phone&&S.clients.find(c=>C.phone(c.phone)===C.phone(phone));
 const srv=S.services.find(v=>v.id===x.serviceId),master=masters().find(m=>m.id===x.staffId&&!m.left&&(!srv||srv.staffIds.includes(m.id)));
 bookingDialog(null,master?.id||'',null,{requestId:x.id,clientId:c?.id||(can('clientEdit')?'__new':''),name:x.name,phone,note:x.comment||'',...(srv&&{serviceId:srv.id}),...(x.want&&x.want>=today()&&{date:x.want})});
}
const callChip=()=>canTasks()?'<button type="button" class="chip-btn" data-act="call-list">Справи: <strong>'+taskRows().length+'</strong></button>':'';
function callList(){
 if(!canTasks())return;
 openDialog('Справи','<div class="actions">'+b('+ Передзвонити','task-call')+b('+ Справа','task-todo')+'</div><div class="call-list">'+(taskRows().join('')||empty('Незакритих справ немає.'))+'</div>');
}
function callDialog(){
 openDialog('Передзвонити',form('task-call','','<div class="field full">Клієнт'+input('clientId','hidden','')+input('clientSearch','search','','placeholder="'+(can('clientView')?'Ім’я або телефон':'Ім’я клієнта')+'" aria-label="Пошук клієнта" autocomplete="off"')+'<div id="client-found"></div></div>'+
  '<div id="new-client-fields" class="form-grid full" hidden>'+field('Ім’я',nameInput('inlineName',''))+field('Телефон',phoneInput('inlinePhone',''))+'</div>'+
  field('Причина',select('reason',Object.entries(callReasons).map(([k,l])=>opt(k,l,'time')).join('')),true)+field('Нотатка',input('note','text','','maxlength="200" placeholder="хоче суботу після обіду"'),true),'Додати'));
 clientFields(db.querySelector('form'));
}
function todoDialog(){
 openDialog('Нова справа',form('task-todo','',field('Що зробити',input('text','text','','required maxlength="200" placeholder="замовити матеріали"'),true)+field('Виконавець',select('staffId',opt('','Не вказано','')+S.staff.filter(m=>!m.left).map(m=>opt(m.id,m.name,'')).join('')))+field('Дата',input('due','date','')),'Додати'));
}
const addTask=(next,v)=>{if(!canTasks())throw Error('Недостатньо прав.');(next.tasks??=[]).push({id:C.id(),date:today(),...v})};
forms['task-call']=(fd,next)=>{
 let clientId=fd.get('clientId');if(!clientId)throw Error('Виберіть наявного клієнта або створіть нового.');
 if(clientId==='__new'){if(!can('clientEdit'))throw Error('Недостатньо прав.');const c={id:C.id(),...cleanClient(next,fd.get('inlineName'),fd.get('inlinePhone'))};next.clients.push(c);clientId=c.id}
 const note=String(fd.get('note')||'').trim();addTask(next,{kind:'call',clientId,reason:fd.get('reason'),...(note&&{note})});
};
forms['task-todo']=(fd,next)=>{
 const text=String(fd.get('text')||'').trim(),staffId=fd.get('staffId'),due=fd.get('due');if(!text)throw Error('Напишіть, що зробити.');
 addTask(next,{kind:'todo',text,...(staffId&&{staffId}),...(due&&{due})});
};
// Закрита справа «Купити» означає покупку; копія потрібна, щоб «Повернути» відновило лічильник.
const boughtBefore=new Map();
async function setTask(id,closed){
 if(!canTasks())return;
 if(id.startsWith('sup-'))return changeSupplies(l=>{const i=l.findIndex(x=>'sup-'+x.id===id);if(i<0)return;if(!closed){l[i]=boughtBefore.get(id)||l[i];return}boughtBefore.set(id,{...l[i]});if(l[i].uses)restock(l[i]);else delete l[i].buy});
 const n=clone(S),x=find(n.tasks??=[],id);
 if(id.startsWith('bd-'))n.tasks=closed?n.tasks.concat({id,kind:'bday',date:today(),done:today()}):n.tasks.filter(y=>y.id!==id);
 else if(!x)return;else if(closed)x.done=today();else delete x.done;
 await saveNow(n);render();
}
Object.assign(actions,{
 'call-list':callList,
 'request-book':bookRequest,
 'task-call':callDialog,
 'task-todo':todoDialog,
 'task-done':async v=>{await setTask(v,true);callList();notify('Справу закрито.');$('#toast').insertAdjacentHTML('beforeend',' '+b('Повернути','task-undo',v,'tiny'))},
 'task-undo':async v=>{$('#toast').textContent='';await setTask(v,false);if(dlg.open)callList()}
});

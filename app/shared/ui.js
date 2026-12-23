'use strict';
// Діалог, поля графіка та конфлікти.
function rangeEditor(i,label,r,pauses){
 const time=(caption,name,value)=>'<label class="time"><span>'+caption+'</span>'+input(name+i,'time',value)+'</label>';
 return '<div class="edit-row'+(pauses?'':' simple')+'"><strong class="day">'+label+'</strong><label class="works"><input type="checkbox" name="on'+i+'" '+(r?'checked':'')+'> Працює</label>'+time('Початок','from',C.time(r?.from??540))+time('Кінець','to',C.time(r?.to??1080))+(pauses?time('Перерва з','pauseFrom',r?.pause?C.time(r.pause.from):'')+time('Перерва до','pauseTo',r?.pause?C.time(r.pause.to):''):'')+'</div>';
}
function saveButton(cls='primary'){return '<div class="error" role="alert"></div><div class="form-actions"><button class="btn '+cls+'">Зберегти</button></div>'}
// Підсумок щойно створеної серії записів.
let bookNote='';
function scheduleNote(type){if(type==='book'){const note=bookNote;bookNote='';return note||'Запис збережено.'}const n=['hours','shifts','override'].includes(type)?C.impacted(S).length:0;return n?'Збережено. Є конфлікти з записами: '+n+'. Їх видно в календарі й у «Команді».':'Зміни збережено.'}
function conflictBanner(){const n=C.impacted(S).length;return n?'<div class="notice conflict-note" role="alert"><span><strong>'+C.plural(n,['неузгоджений запис','неузгоджені записи','неузгоджених записів'])+'.</strong> Поза графіком або накладаються. Зв’яжіться з клієнтами.</span>'+b('Показати конфлікти','show-conflicts','','tiny')+'</div>':''}
const clashChip=()=>{const n=C.impacted(S).length;return n?'<button type="button" class="chip-btn bad" data-act="show-conflicts">Неузгоджені: <strong>'+n+'</strong></button>':''};
function conflictList(){
 // Підказка переносить запис (з підтвердженням), якщо роль може його переносити.
 const chip=(a,staffId,date,start,t)=>movable(a)&&ownCard(staffId)?b(t,'clash-move',[a.id,staffId,date,start].join('|'),'tiny'):'<span class="chip-s">'+esc(t)+'</span>';
 return '<p class="sub">Система нічого не переносить сама. Зв’яжіться з клієнтом, домовтеся про новий час і перенесіть запис вручну.</p><div class="conflict-list">'+C.conflicts(S).map(x=>{const a=x.booking,c=find(S.clients,a.clientId);return '<article class="conflict"><div class="conflict-head"><strong>'+esc(dateLabel(a.date))+' · '+C.time(a.start)+'–'+C.time(a.start+a.duration)+'</strong><span class="badge bad">'+esc(x.reason)+'</span></div><p>'+esc(c?.name||'—')+' · <span class="phone">'+esc(can('clientView')&&C.telShow(c?.phone)||'')+'</span> · '+esc(a.serviceName)+' · '+esc(nameOf(S.staff,a.staffId))+'</p><div class="suggest"><span class="muted">Інший майстер цього дня:</span>'+(x.others.map(o=>chip(a,o.staffId,a.date,o.start,o.name+' · '+C.time(o.start))).join('')||'<span class="muted">вільних немає</span>')+'</div><div class="suggest"><span class="muted">Цей майстер вільний:</span>'+(x.days.map(d=>chip(a,a.staffId,d.date,d.start,dayShort(d.date)+' · '+C.time(d.start))).join('')||'<span class="muted">найближчими тижнями немає</span>')+'</div><div class="actions">'+b('Відкрити запис','edit-book',a.id,'tiny')+(can('bookCancel')&&ownCard(a.staffId)?b('Скасувати запис','cancel-book',a.id,'tiny danger'):'')+'</div></article>'}).join('')+'</div>';
}
function openDialog(title,body){db.innerHTML='<div class="dialog-head"><h2 id="dialog-title">'+title+'</h2>'+b('Закрити','close','','tiny')+'</div>'+body;if(!dlg.open)dlg.showModal();queueMicrotask(focusFirst)}
// ПК: курсор одразу в першому видимому полі. На дотику не чіпаємо: клавіатура закрила б пів екрана.
const touch=()=>phone()||matchMedia('(pointer:coarse)').matches;
function focusFirst(){if(!touch())[...db.querySelectorAll('input:not([type=hidden],[type=checkbox],[type=radio],[type=file]),select,textarea')].find(x=>x.getClientRects().length)?.focus()}
function form(type,id,body,saveLabel='Зберегти'){return '<form data-form="'+type+'" data-id="'+esc(id||'')+'"><div class="form-grid">'+body+'</div><div class="error" role="alert"></div><div class="form-actions"><button class="btn primary">'+saveLabel+'</button></div></form>'}
function getRange(f,i,pauses){if(!f.get('on'+i))return null;const a=C.min(f.get('from'+i)),z=C.min(f.get('to'+i)),p=f.get('pauseFrom'+i),q=f.get('pauseTo'+i);const r=C.row(a,z,pauses&&(p||q)?C.row(C.min(p),C.min(q)):null);if(!C.shiftOK(r))throw Error('Зміна має закінчуватися після початку, а перерва має бути повністю всередині зміни.');return r}
// Власні поля карток співробітника й послуги.
const cardInputs=(defs,old)=>(defs||[]).map(d=>field(esc(d.name),input('field-'+d.id,'text',old?.fields?.[d.id]||'','maxlength="500"'),true)).join('');
function readCardFields(v,fd,defs){if(!defs?.length)return;const list=defs.map(d=>[d.id,String(fd.get('field-'+d.id)||'').trim()]).filter(x=>x[1]);if(list.length)v.fields=Object.fromEntries(list);else delete v.fields}
const cardText=(x,defs)=>(defs||[]).filter(d=>x.fields?.[d.id]).map(d=>d.name+': '+x.fields[d.id]).join(' · ');
Object.assign(actions,{
 'close':()=>dlg.close(),
 'show-conflicts':()=>openDialog('Неузгоджені записи',conflictList()),
 'clash-move':v=>{
  const [id,staffId,date,start]=v.split('|'),a=find(S.bookings,id);if(!a||!movable(a)||!ownCard(staffId))return;
  const next={...a,staffId,date,start:Number(start)},p=C.moveProblem(S,[next]);if(p)return openDialog('Час уже зайнятий','<p>'+esc(p)+'</p>'+b('Назад','show-conflicts'));
  moving={id};confirmMove([next]);
 }
});

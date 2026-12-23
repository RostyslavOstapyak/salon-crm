'use strict';
// Сертифікати: облік, код, оплата, списання, картинка. Гроші CRM не приймає.
let certSearch='',certShow='active';
const certBadge=c=>{const k=C.certStatus(c);return '<span class="badge '+({used:'done',expired:'bad',cancelled:'bad'}[k]||'')+'">'+C.certStatuses[k]+'</span>'};
const certValue=c=>c.kind==='money'?fmt(c.amount):esc(c.service);
const certDay=d=>d.split('-').reverse().join('.');
const certPaidText=c=>c.paid?'Оплачений '+certDay(c.paid.date)+(c.cancelled?.refund?', гроші повернуто':''):'Не оплачений';
function certificates(){
 const edit=can('certEdit'),list=S.certificates||[];
 const tabs='<div class="settings-tabs cert-show" role="group" aria-label="Які сертифікати показати">'+[['active','Активні'],['closed','Закриті'],['all','Усі']].map(([id,t])=>'<button type="button" class="btn" data-act="cert-show" data-id="'+id+'" aria-pressed="'+(id===certShow)+'">'+t+'</button>').join('')+'</div>';
 return head('Сертифікати','Подарункові сертифікати: код, номінал, строк, оплата й залишок.',edit?b('+ Новий сертифікат','new-cert','','primary pinned'):'')+panel((list.length?tabs+'<div class="find">'+input('cert-search','search',certSearch,'placeholder="Код або ім’я" aria-label="Пошук сертифіката"')+'</div>':'')+'<div id="cert-list">'+certList()+'</div>','list-panel');
}
function certList(){
 const q=C.certNorm(certSearch),t=certSearch.trim().toLowerCase(),cell=(l,h)=>'<td data-label="'+l+'">'+h+'</td>';
 const shown=c=>certShow==='all'||(C.certStatus(c)==='active')===(certShow==='active');
 const rows=(S.certificates||[]).filter(c=>shown(c)&&(!t||q&&C.certNorm(c.code).includes(q)||(c.name||'').toLowerCase().includes(t))).sort((a,b)=>b.issued.localeCompare(a.issued)||a.code.localeCompare(b.code)).map(c=>'<tr class="row-link" data-act="open-cert" data-id="'+esc(c.id)+'"><th scope="row"><button type="button" class="row-name cert-code">'+esc(c.code)+'</button></th>'+cell('Отримувач',esc(c.name||'—'))+cell('Номінал',certValue(c))+cell('Залишок',c.kind==='money'?fmt(C.certLeft(c)):'—')+cell('Діє до',certDay(c.expires))+cell('Оплата',esc(certPaidText(c)))+cell('Статус',certBadge(c))+'</tr>').join('');
 return rows?'<table class="table"><thead><tr><th scope="col">Код</th><th scope="col">Отримувач</th><th scope="col">Номінал</th><th scope="col">Залишок</th><th scope="col">Діє до</th><th scope="col">Оплата</th><th scope="col">Статус</th></tr></thead><tbody>'+rows+'</tbody></table>':empty(!(S.certificates||[]).length?'Сертифікатів ще немає. Створіть перший.':certShow==='all'?'Сертифікатів не знайдено.':'Тут сертифікатів не знайдено. Перевірте «Усі».');
}
function certDialog(){
 openDialog('Новий сертифікат',form('cert','',field('Вид',select('kind',opt('money','На суму, грн','money')+opt('service','На послугу','money')))+field('Сума, грн',input('amount','number','','min="1" max="10000000" step="0.01"'))+field('Послуга',input('service','text','','maxlength="120" placeholder="Наприклад, класичний масаж"'))+field('Дійсний до',input('expires','date',C.addMonths(today(),C.certMonthsOf(S)),'required'))+field('Ім’я отримувача',input('name','text','','maxlength="120"'))+field('Нотатка',input('note','text','','maxlength="200"'),true),'Створити'));
 db.querySelector('[name=service]').closest('label').hidden=true;
}
function certCard(c){
 const edit=can('certEdit'),left=C.certLeft(c),live=C.certStatus(c)==='active',used=C.certUsed(c);
 const uses=(c.uses||[]).map(u=>'<li>'+esc(dateLabel(u.date))+' — <strong>'+fmt(u.amount)+'</strong>'+(u.booking?' (за записом)':'')+'</li>').join('');
 // Ціну сертифіката на послугу питаємо під час оплати; підказка з прайсу.
 const price=c.kind==='service'?S.services.find(x=>x.name.toLowerCase()===c.service.toLowerCase())?.price:0;
 const pay=!edit||c.paid||c.cancelled?'':c.kind==='money'?'<div class="actions">'+b('Позначити оплаченим','pay-cert',c.id,'primary')+'</div>':'<form data-form="cert-pay" data-id="'+esc(c.id)+'" class="cert-use"><div class="form-grid">'+field('Сплачено, грн',input('sum','number',price||'','min="0.01" max="10000000" step="0.01" required'))+'</div><div class="error" role="alert"></div><div class="form-actions"><button class="btn primary">Позначити оплаченим</button></div></form>';
 openDialog('Сертифікат '+esc(c.code),'<dl class="cert-facts"><dt>Статус</dt><dd>'+certBadge(c)+'</dd><dt>Оплата</dt><dd>'+esc(certPaidText(c))+(c.paid?' · '+fmt(c.paid.sum):'')+'</dd><dt>Номінал</dt><dd>'+certValue(c)+'</dd>'+(c.kind==='money'?'<dt>Залишок</dt><dd>'+fmt(left)+'</dd>':'')+'<dt>Видано</dt><dd>'+esc(dateLabel(c.issued))+'</dd><dt>Діє до</dt><dd>'+certDay(c.expires)+'</dd>'+(c.name?'<dt>Отримувач</dt><dd>'+esc(c.name)+'</dd>':'')+(c.note?'<dt>Нотатка</dt><dd>'+esc(c.note)+'</dd>':'')+'</dl>'+(uses?'<h3>Списання</h3><ul class="cert-uses">'+uses+'</ul>':'')+pay
 +(edit&&live&&c.kind==='money'?'<form data-form="cert-use" data-id="'+esc(c.id)+'" class="cert-use"><div class="form-grid">'+field('Списати без запису, грн',input('amount','number','','min="0.01" max="'+left+'" step="0.01" required'))+'</div><div class="error" role="alert"></div><div class="form-actions"><button class="btn">Списати</button></div></form>':'')
 +'<div class="actions cert-actions">'+b('Картинка','cert-image',c.id)+b('Друк','print-cert',c.id)+(edit&&live?b(c.kind==='money'?'Закрити з залишком':'Позначити використаним','close-cert',c.id):'')+(edit&&!used&&!c.cancelled?b('Скасувати сертифікат','cancel-cert',c.id,'danger'):'')+(edit&&!used?b('Видалити','delete-cert',c.id,'danger'):'')+'</div>'+(edit&&used?'<p class="sub">Використаний сертифікат не видаляється й не скасовується.</p>':''));
}
// Картинка: три готові фони, підписи власник перетягує. Місця в частках ширини й висоти.
const certW=1400,certH=990,certBgs=['Кремовий','Темний','Зелений'];
const certPos={salon:[.5,.14],title:[.5,.27],name:[.5,.39],value:[.5,.52],code:[.5,.68],date:[.5,.8],note:[.5,.89]};
let certDraft=null,certDrag='';
function certTexts(c){return {salon:(S.salonName||'Салон').toUpperCase(),title:'Подарунковий сертифікат',name:c.name?'для '+c.name:'',value:c.kind==='money'?fmt(c.amount):c.service,code:c.code,date:'Діє до '+certDay(c.expires),note:c.note||''}}
function certDraw(canvas,c,design){
 const g=canvas.getContext('2d'),[from,to,ink,line]=[['#fdfaf2','#f1e7cf','#3a3226','#b8a27a'],['#232733','#10121a','#f3ead6','#c9a961'],['#e9f3ee','#c8e0d4','#1f3d32','#276958']][design.bg];
 canvas.width=certW;canvas.height=certH;
 const fill=g.createLinearGradient(0,0,certW,certH);fill.addColorStop(0,from);fill.addColorStop(1,to);g.fillStyle=fill;g.fillRect(0,0,certW,certH);
 g.strokeStyle=line;g.lineWidth=8;g.strokeRect(36,36,certW-72,certH-72);g.lineWidth=2;g.strokeRect(56,56,certW-112,certH-112);
 g.fillStyle=ink;g.textAlign='center';g.textBaseline='middle';
 const font={salon:'40px Georgia',title:'68px Georgia',name:'42px Georgia',value:'bold 84px Georgia',code:'bold 64px Consolas, monospace',date:'34px Georgia',note:'italic 30px Georgia'};
 for(const [k,t] of Object.entries(certTexts(c))){if(!t)continue;const [x,y]=design.pos[k]||certPos[k];g.font=font[k];g.fillText(t,x*certW,y*certH,certW-140)}
}
const certDesign=()=>clone(S.certDesign||{bg:0,pos:{}});
function certImage(c){
 certDraft=certDesign();const own=isOwner();
 openDialog('Картинка сертифіката','<canvas id="cert-canvas" data-id="'+esc(c.id)+'" tabindex="0" role="img" aria-label="'+esc(Object.values(certTexts(c)).filter(Boolean).join(', '))+'"'+(own?' class="movable"':'')+'></canvas><div class="form-grid">'+field('Фон',select('certBg',certBgs.map((t,i)=>opt(String(i),t,String(certDraft.bg))).join('')))+(own?field('Підпис для стрілок',select('certLabel',Object.entries(C.certLabels).map(([k,t])=>opt(k,t,'title')).join(''))):'')+'</div>'+(own?'<p class="sub">Перетягуйте підписи мишею чи пальцем або виберіть підпис і рухайте стрілками. Розташування спільне для всіх сертифікатів.</p>':'')+'<div class="actions">'+b('Завантажити PNG','cert-png',c.id,'primary')+(own?b('Зберегти вигляд','cert-design')+b('Початковий вигляд','cert-reset',c.id):'')+'</div>');
 certRepaint();
}
function certRepaint(){const el=db.querySelector('#cert-canvas');if(el)certDraw(el,find(S.certificates,el.dataset.id),certDraft)}
const clamp01=n=>Math.round(Math.min(1,Math.max(0,n))*1000)/1000;
function certMove(e){
 const el=e.target,r=el.getBoundingClientRect();
 certDraft.pos[certDrag]=[clamp01((e.clientX-r.left)/r.width),clamp01((e.clientY-r.top)/r.height)];certRepaint();
}
document.addEventListener('pointerdown',e=>{
 if(e.target.id!=='cert-canvas'||!isOwner())return;
 const r=e.target.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height,texts=certTexts(find(S.certificates,e.target.dataset.id));
 const near=Object.keys(C.certLabels).filter(k=>texts[k]).map(k=>{const p=certDraft.pos[k]||certPos[k];return [Math.abs(p[1]-y),Math.abs(p[0]-x),k]}).sort((a,b)=>a[0]-b[0])[0];
 if(!near||near[0]>.07||near[1]>.35)return;
 certDrag=near[2];db.querySelector('[name=certLabel]').value=certDrag;e.target.setPointerCapture(e.pointerId);e.preventDefault();
});
document.addEventListener('pointermove',e=>{if(certDrag&&e.target.id==='cert-canvas')certMove(e)});
for(const type of ['pointerup','pointercancel'])document.addEventListener(type,()=>{certDrag=''});
document.addEventListener('keydown',e=>{
 const step={ArrowLeft:[-.01,0],ArrowRight:[.01,0],ArrowUp:[0,-.01],ArrowDown:[0,.01]}[e.key];
 if(e.target.id!=='cert-canvas'||!step||!isOwner())return;
 e.preventDefault();const k=db.querySelector('[name=certLabel]').value,p=certDraft.pos[k]||certPos[k];
 certDraft.pos[k]=[clamp01(p[0]+step[0]),clamp01(p[1]+step[1])];certRepaint();
});
function certPrint(c){
 const el=document.createElement('div'),canvas=document.createElement('canvas');el.id='print-cert';
 certDraw(canvas,c,certDesign());el.append(canvas);document.body.append(el);
 addEventListener('afterprint',()=>el.remove(),{once:true});print();
}
function certMake(next,fields){
 const list=next.certificates??=[],used=new Set(list.map(c=>C.certNorm(c.code)));let code;
 const buf=new Uint32Array(7);do{crypto.getRandomValues(buf);let i=0;code=C.certCode(()=>buf[i++]/4294967296)}while(used.has(C.certNorm(code)));
 list.push({id:C.id(),code,issued:today(),...fields});
}
// Дія з карткою: зміна, збереження, закрити діалог.
async function certChange(id,change,message,undo){
 const next=clone(S);change(find(next.certificates,id),next);
 const toast=undo?await saveUndoable(next,[['certificates',id]],message):null;
 if(!undo){if(window.SalonServer)await saveServer(next);else save(next)}
 dlg.close();render();if(toast)toast();else notify(message);
}
forms['cert']=(fd,next)=>{
 const kind=fd.get('kind'),name=String(fd.get('name')).trim(),note=String(fd.get('note')).trim(),expires=fd.get('expires');
 if(!C.dateOK(expires)||expires<today())throw Error('Вкажіть строк дії не раніше сьогодні.');
 const f={kind,expires,...(name?{name}:{}),...(note?{note}:{})};
 if(kind==='money'){f.amount=C.money(Number(fd.get('amount')));if(!(f.amount>0))throw Error('Номінал має бути більший за нуль.');f.uses=[]}
 else{f.service=String(fd.get('service')).trim();if(!f.service)throw Error('Вкажіть послугу.')}
 certMake(next,f);
};
forms['cert-pay']=(fd,next,id)=>{
 const c=find(next.certificates,id),sum=C.money(Number(fd.get('sum')));
 if(!(sum>0))throw Error('Сума має бути більша за нуль.');
 c.paid={date:today(),sum};
};
forms['cert-use']=(fd,next,id)=>{
 const c=find(next.certificates,id),n=C.money(Number(fd.get('amount')));
 if(!(n>0))throw Error('Сума має бути більша за нуль.');if(n>C.certLeft(c))throw Error('Сума більша за залишок: '+fmt(C.certLeft(c))+'.');
 c.uses.push({date:today(),amount:n});
};
Object.assign(actions,{
 'new-cert':()=>certDialog(),
 'open-cert':v=>certCard(find(S.certificates,v)),
 'cert-show':v=>{certShow=v;render()},
 'print-cert':v=>{dlg.close();certPrint(find(S.certificates,v))},
 'pay-cert':v=>certChange(v,c=>{c.paid={date:today(),sum:c.amount}},'Сертифікат позначено оплаченим.'),
 'close-cert':async v=>{if(!confirm('Позначити сертифікат використаним? Повернути його буде не можна.'))return;await certChange(v,c=>{c.closed=true},'Сертифікат позначено використаним.')},
 'cancel-cert':v=>{
  const c=find(S.certificates,v),act=(label,refund,cls)=>b(label,'cancel-cert-do',v+'|'+refund,cls);
  openDialog('Скасувати сертифікат?',(c.paid?'<p>Повернути гроші? «Так» прибере '+fmt(c.paid.sum)+' з виторгу, «Ні» залишить.</p>':'<p>Сертифікат лишиться в списку зі статусом «Скасований».</p>')+'<div class="form-actions">'+b('Назад','open-cert',v)+(c.paid?act('Ні, лишити у виторгу',0,'')+act('Так, повернути',1,'danger'):act('Скасувати сертифікат',0,'danger'))+'</div>');
 },
 'cancel-cert-do':v=>{const [id,refund]=v.split('|');return certChange(id,c=>{if(C.certUsed(c))throw Error('Використаний сертифікат не скасовується.');c.cancelled={date:today(),refund:refund==='1'}},'Сертифікат скасовано.')},
 'delete-cert':async v=>{
  const c=find(S.certificates,v);if(C.certUsed(c)||!confirm(c.paid?'Видалити сертифікат остаточно? Його оплата '+fmt(c.paid.sum)+' зникне з виторгу.':'Видалити сертифікат остаточно?'))return;
  await certChange(v,(x,next)=>{next.certificates=next.certificates.filter(y=>y!==x)},'Сертифікат видалено.',true);
 },
 'cert-image':v=>certImage(find(S.certificates,v)),
 'cert-png':v=>{
  const c=find(S.certificates,v);
  db.querySelector('#cert-canvas').toBlob(blob=>{const u=URL.createObjectURL(blob),l=document.createElement('a');l.href=u;l.download='certificate-'+c.code+'.png';l.click();setTimeout(()=>URL.revokeObjectURL(u),1000)});
 },
 'cert-design':async()=>{const next=clone(S);next.certDesign=certDraft;if(window.SalonServer)await saveServer(next);else save(next);notify('Вигляд збережено.')},
 'cert-reset':()=>{certDraft={bg:0,pos:{}};db.querySelector('[name=certBg]').value='0';certRepaint()}
});
document.addEventListener('input',e=>{if(e.target.name==='cert-search'){certSearch=e.target.value;$('#cert-list').innerHTML=certList()}});
document.addEventListener('change',e=>{
 if(e.target.name==='certBg'){certDraft.bg=Number(e.target.value);return certRepaint()}
 const f=e.target.closest('[data-form=cert]');if(!f||e.target.name!=='kind')return;const m=e.target.value==='money';f.amount.closest('label').hidden=!m;f.amount.required=m;f.service.closest('label').hidden=m;f.service.required=!m;
});

'use strict';
// Сертифікати: облік, код, списання частини номіналу, друк. Гроші CRM не приймає.
let certSearch='';
const certBadge=c=>{const k=C.certStatus(c);return '<span class="badge '+({used:'done',expired:'bad'}[k]||'')+'">'+C.certStatuses[k]+'</span>'};
const certValue=c=>c.kind==='money'?fmt(c.amount):esc(c.service);
function certificates(){
 const edit=can('certEdit'),list=S.certificates||[];
 return head('Сертифікати','Подарункові сертифікати: код, номінал, строк і залишок.',edit?b('+ Новий сертифікат','new-cert','','primary pinned'):'')+panel((list.length?'<div class="find">'+input('cert-search','search',certSearch,'placeholder="Код або ім’я" aria-label="Пошук сертифіката"')+'</div>':'')+'<div id="cert-list">'+certList()+'</div>','list-panel');
}
function certList(){
 const q=C.certNorm(certSearch),t=certSearch.trim().toLowerCase(),cell=(l,h)=>'<td data-label="'+l+'">'+h+'</td>';
 const rows=(S.certificates||[]).filter(c=>!certSearch.trim()||q&&C.certNorm(c.code).includes(q)||(c.name||'').toLowerCase().includes(t)).sort((a,b)=>b.issued.localeCompare(a.issued)||a.code.localeCompare(b.code)).map(c=>'<tr class="row-link" data-act="open-cert" data-id="'+esc(c.id)+'"><th scope="row"><button type="button" class="row-name cert-code">'+esc(c.code)+'</button></th>'+cell('Отримувач',esc(c.name||'—'))+cell('Номінал',certValue(c))+cell('Залишок',c.kind==='money'?fmt(C.certLeft(c)):'—')+cell('Діє до',esc(dateLabel(c.expires)))+cell('Статус',certBadge(c))+'</tr>').join('');
 return rows?'<table class="table"><thead><tr><th scope="col">Код</th><th scope="col">Отримувач</th><th scope="col">Номінал</th><th scope="col">Залишок</th><th scope="col">Діє до</th><th scope="col">Статус</th></tr></thead><tbody>'+rows+'</tbody></table>':empty((S.certificates||[]).length?'Сертифікатів не знайдено.':'Сертифікатів ще немає. Створіть перший.');
}
function certDialog(){
 const d=new Date();d.setFullYear(d.getFullYear()+1);
 openDialog('Новий сертифікат',form('cert','',field('Вид',select('kind',opt('money','На суму, грн','money')+opt('service','На послугу','money')))+field('Сума, грн',input('amount','number','','min="1" max="10000000" step="0.01"'))+field('Послуга',input('service','text','','maxlength="120" placeholder="Наприклад, класичний масаж"'))+field('Дійсний до',input('expires','date',C.dateKey(d),'required'))+field('Ім’я отримувача',input('name','text','','maxlength="120"'))+field('Нотатка',input('note','text','','maxlength="200"'),true),'Створити'));
 db.querySelector('[name=service]').closest('label').hidden=true;
}
function certCard(c){
 const edit=can('certEdit'),left=C.certLeft(c),live=C.certStatus(c)==='active';
 const uses=(c.uses||[]).map(u=>'<li>'+esc(dateLabel(u.date))+' — <strong>'+fmt(u.amount)+'</strong></li>').join('');
 openDialog('Сертифікат '+esc(c.code),'<dl class="cert-facts"><dt>Статус</dt><dd>'+certBadge(c)+'</dd><dt>Номінал</dt><dd>'+certValue(c)+'</dd>'+(c.kind==='money'?'<dt>Залишок</dt><dd>'+fmt(left)+'</dd>':'')+'<dt>Видано</dt><dd>'+esc(dateLabel(c.issued))+'</dd><dt>Діє до</dt><dd>'+esc(dateLabel(c.expires))+'</dd>'+(c.name?'<dt>Отримувач</dt><dd>'+esc(c.name)+'</dd>':'')+(c.note?'<dt>Нотатка</dt><dd>'+esc(c.note)+'</dd>':'')+'</dl>'+(uses?'<h3>Списання</h3><ul class="cert-uses">'+uses+'</ul>':'')
 +(edit&&live&&c.kind==='money'?'<form data-form="cert-use" data-id="'+esc(c.id)+'" class="cert-use"><div class="form-grid">'+field('Списати, грн',input('amount','number','','min="0.01" max="'+left+'" step="0.01" required'))+'</div><div class="error" role="alert"></div><div class="form-actions"><button class="btn primary">Списати</button></div></form>':'')
 +'<div class="actions cert-actions">'+b('Друк / зберегти PDF','print-cert',c.id,'primary')+(edit&&live?b(c.kind==='money'?'Закрити з залишком':'Позначити використаним','close-cert',c.id):'')+(edit?b('Видалити','delete-cert',c.id,'danger'):'')+'</div>');
}
function certPrint(c){
 const el=document.createElement('div');el.id='print-cert';
 el.innerHTML='<article class="cert-sheet"><p class="cert-salon">'+esc(S.salonName||'Салон')+'</p><h1>Подарунковий сертифікат</h1>'+(c.name?'<p class="cert-for">для '+esc(c.name)+'</p>':'')+'<p class="cert-value">'+certValue(c)+'</p><p class="cert-code">'+esc(c.code)+'</p><p class="cert-date">Діє до '+esc(dateLabel(c.expires))+'</p>'+(c.note?'<p class="cert-note">'+esc(c.note)+'</p>':'')+'</article>';
 document.body.append(el);
 addEventListener('afterprint',()=>el.remove(),{once:true});print();
}
function certMake(next,fields){
 const list=next.certificates??=[],used=new Set(list.map(c=>C.certNorm(c.code)));let code;
 const buf=new Uint32Array(7);do{crypto.getRandomValues(buf);let i=0;code=C.certCode(()=>buf[i++]/4294967296)}while(used.has(C.certNorm(code)));
 list.push({id:C.id(),code,issued:today(),...fields});
}
forms['cert']=(fd,next)=>{
 const kind=fd.get('kind'),name=String(fd.get('name')).trim(),note=String(fd.get('note')).trim(),expires=fd.get('expires');
 if(!C.dateOK(expires)||expires<today())throw Error('Вкажіть строк дії не раніше сьогодні.');
 const f={kind,expires,...(name?{name}:{}),...(note?{note}:{})};
 if(kind==='money'){f.amount=C.money(Number(fd.get('amount')));if(!(f.amount>0))throw Error('Номінал має бути більший за нуль.');f.uses=[]}
 else{f.service=String(fd.get('service')).trim();if(!f.service)throw Error('Вкажіть послугу.')}
 certMake(next,f);
};
forms['cert-use']=(fd,next,id)=>{
 const c=find(next.certificates,id),n=C.money(Number(fd.get('amount')));
 if(!(n>0))throw Error('Сума має бути більша за нуль.');if(n>C.certLeft(c))throw Error('Сума більша за залишок: '+fmt(C.certLeft(c))+'.');
 c.uses.push({date:today(),amount:n});
};
Object.assign(actions,{
 'new-cert':()=>certDialog(),
 'open-cert':v=>certCard(find(S.certificates,v)),
 'print-cert':v=>{dlg.close();certPrint(find(S.certificates,v))},
 'close-cert':async v=>{const next=clone(S);find(next.certificates,v).closed=true;if(window.SalonServer)await saveServer(next);else save(next);dlg.close();render();notify('Сертифікат позначено використаним.')},
 'delete-cert':async v=>{if(!confirm('Видалити сертифікат остаточно?'))return;const next=clone(S);next.certificates=next.certificates.filter(c=>c.id!==v);if(window.SalonServer)await saveServer(next);else save(next);dlg.close();render();notify('Сертифікат видалено.')}
});
document.addEventListener('input',e=>{if(e.target.name==='cert-search'){certSearch=e.target.value;$('#cert-list').innerHTML=certList()}});
document.addEventListener('change',e=>{const f=e.target.closest('[data-form=cert]');if(!f||e.target.name!=='kind')return;const m=e.target.value==='money';f.amount.closest('label').hidden=!m;f.amount.required=m;f.service.closest('label').hidden=m;f.service.required=!m});

'use strict';
// Витратники: перелік, «Треба купити» та приблизний розхід.
const canSupply=()=>can('supplyEdit');
const supplyList=()=>can('supplyView')&&S.supplies||[];
// Якщо роль бачить не всі записи, лічильники рахує сервер; після нової покупки в цій вкладці лічильник нульовий.
function supplyCount(x){
 const sent=S.supplyUsed;
 if(!sent)return {used:C.supplyUsed(S,x),today:C.supplyVisits(S,x.id,today(),today())};
 const c=sent[x.id];
 return c?{used:c.since===x.since&&c.base===(x.base||0)?c.used:0,today:c.today}:{used:0,today:0};
}
const tracked=x=>Boolean(S.supplyTracking&&x.uses);
const supplyDue=()=>S.supplyTracking&&canSupply()?supplyList().filter(x=>x.uses&&!x.buy&&supplyCount(x).used>=C.supplyLimit(S,x)):[];
function supplyAlerts(){
 return supplyDue().map(x=>'<div class="notice supply-alert" role="status"><span><strong>Перевірте наявність: '+esc(x.name)+'.</strong> Використано приблизно '+supplyCount(x).used+' із '+x.uses+' візитів.</span><span class="actions">'+b('Вистачає','supply-enough',x.id,'tiny')+b('Мало, купити','supply-buy',x.id,'tiny primary')+'</span></div>').join('');
}
function supplies(){
 const edit=canSupply(),rows=supplyList().map(x=>{
  const sub=[x.note,tracked(x)&&'використано приблизно '+supplyCount(x).used+' із '+x.uses+' візитів'].filter(Boolean).join(' · ');
  return '<div class="entry supply"><div class="entry-data"><strong>'+esc(x.name)+'</strong>'+(x.buy?' <span class="badge noshow">Треба купити</span>':'')+(sub?'<p class="sub">'+esc(sub)+'</p>':'')+'</div>'+(edit?'<div class="actions"><label class="works"><input type="checkbox" data-act="supply-flag" data-id="'+esc(x.id)+'" aria-label="Треба купити: '+esc(x.name)+'"'+(x.buy?' checked':'')+'> Треба купити</label>'+(tracked(x)?b('Купили нову','supply-new',x.id,'tiny'):'')+b('Змінити','edit-supply',x.id,'tiny')+'</div>':'')+'</div>';
 }).join('');
 return head('Витратники','Лак, фарба, олії та інше, що закінчується.',edit?b('+ Витратник','new-supply','','primary pinned'):'')+supplyAlerts()+panel(rows||empty('Витратників ще немає. Додайте перший.'),'list-panel');
}
function supplyDialog(old){
 openDialog(old?'Змінити витратник':'Новий витратник',form('supply',old?.id,field('Назва',input('name','text',old?.name||'','required maxlength="80"'),true)+field('Примітка',input('note','text',old?.note||'','maxlength="200"'),true)+(S.supplyTracking?field('Приблизний розхід: вистачає приблизно на N візитів',input('uses','number',old?.uses||'','min="0" max="100000" step="1" inputmode="numeric"')+'<span class="sub">Це ваш орієнтир, а не точний облік. Порожньо або 0: не рахувати.</span>',true):'')+(old?'<div class="full">'+b('Видалити витратник','del-supply',old.id,'danger')+'</div>':'')));
}
// «Купили нову»: відлік із сьогодні, сьогоднішні вже зроблені візити не рахуються.
function restock(x){x.since=today();x.base=supplyCount(x).today;delete x.buy;delete x.snooze}
async function changeSupplies(change){
 if(!canSupply())throw Error('Недостатньо прав.');
 const n=clone(S);change(n.supplies??=[],n);await saveNow(n);render();
}
forms['supply']=(fd,next,id)=>{
 if(!canSupply())throw Error('Недостатньо прав.');
 const name=String(fd.get('name')).trim(),note=String(fd.get('note')||'').trim();if(!name)throw Error('Вкажіть назву.');
 const list=next.supplies??=[],x=id?find(list,id):{id:C.id()};if(!x)throw Error('Витратник уже видалено.');
 if(!id)list.push(x);x.name=name;if(note)x.note=note;else delete x.note;
 if(!fd.has('uses'))return;
 const uses=Number(fd.get('uses')||0);if(!Number.isInteger(uses)||uses<0||uses>100000)throw Error('Кількість візитів: ціле число від 0 до 100000.');
 if(!uses){delete x.uses;delete x.snooze;return}
 if(!x.since)restock(x);
 if(x.uses!==uses)delete x.snooze;x.uses=uses;
};
Object.assign(actions,{
 'new-supply':()=>supplyDialog(),
 'edit-supply':v=>supplyDialog(find(supplyList(),v)),
 'del-supply':async v=>{if(!confirm('Видалити витратник?'))return;await changeSupplies((l,n)=>n.supplies=l.filter(x=>x.id!==v));dlg.close();notify('Витратник видалено.')},
 'supply-flag':async v=>{try{await changeSupplies(l=>{const x=find(l,v);if(x.buy)delete x.buy;else x.buy=true})}catch(e){render();throw e}},
 'supply-buy':async v=>{await changeSupplies(l=>find(l,v).buy=true);notify('Додано «Треба купити».')},
 // Наступне нагадування ще через десяту частину N.
 'supply-enough':async v=>{await changeSupplies(l=>{const x=find(l,v);x.snooze=supplyCount(x).used+Math.max(1,Math.round(x.uses/10))});notify('Нагадаємо пізніше.')},
 'supply-new':async v=>{await changeSupplies(l=>restock(find(l,v)));notify('Лічильник обнулено.')}
});

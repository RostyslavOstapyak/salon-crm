'use strict';
// Послуги.
let serviceSearch='';
function services(){return head('Послуги','Тривалість, ціна та майстри, які виконують послугу.',can('serviceEdit')?b('+ Послуга','new-service','','primary pinned'):'')+panel((S.services.length?'<div class="find">'+input('service-search','search',serviceSearch,'placeholder="Назва послуги" aria-label="Пошук послуг"')+'</div>':'')+'<div id="service-list">'+serviceList()+'</div>','list-panel')}
function serviceList(){
 const cell=(label,html)=>'<td data-label="'+label+'">'+html+'</td>',edit=can('serviceEdit'),q=serviceSearch.trim().toLowerCase();
 const rows=S.services.filter(v=>v.name.toLowerCase().includes(q)).map(v=>'<tr'+(edit?' class="row-link" data-act="edit-service" data-id="'+esc(v.id)+'"':'')+'><th scope="row">'+(edit?'<button type="button" class="row-name">'+esc(v.name)+'</button>':esc(v.name))+'</th>'+cell('Тривалість',v.duration+' хв')+cell('Ціна',fmt(v.price))+cell('Хто виконує','<span class="people">'+(v.staffIds.map(i=>find(S.staff,i)).filter(Boolean).map(m=>'<span class="person"><span class="dot" style="background:'+m.color+'"></span>'+esc(m.name)+'</span>').join('')||'<span class="muted">Немає призначених майстрів</span>')+'</span>')+'</tr>').join('');
 return rows?'<table class="table"><thead><tr><th scope="col">Назва</th><th scope="col">Тривалість</th><th scope="col">Ціна</th><th scope="col">Хто виконує</th></tr></thead><tbody>'+rows+'</tbody></table>':empty(S.services.length?'Послуг не знайдено.':'Послуг ще немає. Додайте першу.');
}
function serviceDialog(old){openDialog(old?'Редагувати послугу':'Нова послуга',form('service',old?.id,field('Назва',input('name','text',old?.name||'','required maxlength="120"'),true)+field('Тривалість, хв',input('duration','number',old?.duration??60,'min="5" max="720" required'))+field('Ціна, грн',input('price','number',old?.price??0,'min="0" max="1000000" step="0.01" required'))+'<fieldset class="full"><legend>Хто виконує</legend>'+(masters().length?'<div class="find">'+input('eligible-search','search','','placeholder="Ім’я майстра" aria-label="Пошук майстра"')+'</div><p id="eligible-none" class="muted" hidden>Нікого не знайдено.</p>':'')+'<div class="checklist">'+(masters().map(x=>'<label><input type="checkbox" name="eligible" value="'+esc(x.id)+'" '+((old?old.staffIds.includes(x.id):masters().length===1)?'checked':'')+'> '+esc(x.name)+'</label>').join('')||'<span class="muted">Спершу додайте майстра в розділі «Майстри».</span>')+'</div></fieldset>'))}
forms['service']=(fd,next,id)=>{const name=String(fd.get('name')).trim(),staffIds=fd.getAll('eligible');if(!name||!staffIds.length)throw Error('Вкажіть назву і принаймні одного майстра.');const v={id:id||C.id(),name,duration:Number(fd.get('duration')),price:Number(fd.get('price')),staffIds};if(id)Object.assign(find(next.services,id),v);else next.services.push(v)};
Object.assign(actions,{
 'new-service':()=>serviceDialog(),
 'edit-service':v=>serviceDialog(find(S.services,v))
});
document.addEventListener('input',e=>{if(e.target.name==='service-search'){serviceSearch=e.target.value;$('#service-list').innerHTML=serviceList()}});
// Filtering only hides masters: hidden checkboxes stay checked and are saved.
document.addEventListener('input',e=>{if(e.target.name!=='eligible-search')return;const q=e.target.value.trim().toLowerCase(),all=[...e.target.closest('fieldset').querySelectorAll('.checklist label')];for(const l of all)l.hidden=!l.textContent.toLowerCase().includes(q);$('#eligible-none').hidden=all.some(l=>!l.hidden)});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.name==='eligible-search')e.preventDefault()});

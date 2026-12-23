'use strict';
// Послуги.
let serviceSearch='';
const thumb=v=>v.image?'<img class="thumb" src="'+esc(v.image)+'" alt="">':'';
// Квадратна мініатюра 160px: кілька КБ, тому лежить прямо в даних.
async function shrinkImage(file){
 if(file.size>25e6)throw Error('Файл завеликий.');
 let pic;try{pic=await createImageBitmap(file)}catch{throw Error('Це не картинка або браузер не читає такий формат.')}
 const side=Math.min(pic.width,pic.height),box=document.createElement('canvas');box.width=box.height=160;
 const g=box.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,160,160);g.drawImage(pic,(pic.width-side)/2,(pic.height-side)/2,side,side,0,0,160,160);
 for(const q of [.82,.6,.4]){const url=box.toDataURL('image/jpeg',q);if(url.length<=C.imageMax)return url}
 throw Error('Не вдалося стиснути картинку.');
}
function showImage(f,url){f.elements.image.value=url;f.querySelector('#image-preview').innerHTML=url?thumb({image:url})+b('Прибрати картинку','drop-image','','tiny'):''}
function services(){return head('Послуги','Тривалість, ціна та майстри, які виконують послугу.',can('serviceEdit')?b('+ Послуга','new-service','','primary pinned'):'')+panel((S.services.length?'<div class="find">'+input('service-search','search',serviceSearch,'placeholder="Назва послуги" aria-label="Пошук послуг"')+'</div>':'')+'<div id="service-list">'+serviceList()+'</div>','list-panel')}
function serviceList(){
 const cell=(label,html)=>'<td data-label="'+label+'">'+html+'</td>',edit=can('serviceEdit'),q=serviceSearch.trim().toLowerCase();
 const rows=S.services.filter(v=>v.name.toLowerCase().includes(q)).map(v=>'<tr'+(edit?' class="row-link" data-act="edit-service" data-id="'+esc(v.id)+'"':'')+'><th scope="row">'+thumb(v)+(edit?'<button type="button" class="row-name">'+esc(v.name)+'</button>':esc(v.name))+(cardText(v,S.serviceFields)?'<small class="card-text">'+esc(cardText(v,S.serviceFields))+'</small>':'')+'</th>'+cell('Тривалість',v.duration+' хв')+cell('Ціна',fmt(v.price))+cell('Хто виконує','<span class="people">'+(v.staffIds.map(i=>find(S.staff,i)).filter(Boolean).map(m=>'<span class="person"><span class="dot" style="background:'+m.color+'"></span>'+esc(m.name)+'</span>').join('')||'<span class="muted">Немає призначених майстрів</span>')+'</span>')+'</tr>').join('');
 return rows?'<table class="table"><thead><tr><th scope="col">Назва</th><th scope="col">Тривалість</th><th scope="col">Ціна</th><th scope="col">Хто виконує</th></tr></thead><tbody>'+rows+'</tbody></table>':empty(S.services.length?'Послуг не знайдено.':'Послуг ще немає. Додайте першу.');
}
function serviceDialog(old){openDialog(old?'Редагувати послугу':'Нова послуга',form('service',old?.id,field('Назва',input('name','text',old?.name||'','required maxlength="120"'),true)+field('Тривалість, хв',input('duration','number',old?.duration??60,'min="5" max="720" required'))+field('Ціна, грн',input('price','number',old?.price??0,'min="0" max="1000000" step="0.01" required'))+cardInputs(S.serviceFields,old)+(window.SalonServer?'<label class="check full"><input type="checkbox" name="online"'+(old?.noOnline?'':' checked')+'> Доступна онлайн</label>':'')+field('Картинка (необов’язково)','<input type="file" name="imageFile" accept="image/*">',true)+input('image','hidden',old?.image||'')+'<div id="image-preview" class="full image-preview">'+(old?.image?thumb(old)+b('Прибрати картинку','drop-image','','tiny'):'')+'</div>'+'<fieldset class="full"><legend>Хто виконує</legend>'+(masters().length?'<div class="find">'+input('eligible-search','search','','placeholder="Ім’я майстра" aria-label="Пошук майстра"')+'</div><p id="eligible-none" class="muted" hidden>Нікого не знайдено.</p>':'')+'<div class="checklist">'+(masters().map(x=>'<label><input type="checkbox" name="eligible" value="'+esc(x.id)+'" '+((old?old.staffIds.includes(x.id):masters().length===1)?'checked':'')+'> '+esc(x.name)+'</label>').join('')||'<span class="muted">Спершу додайте майстра в розділі «Майстри».</span>')+'</div></fieldset>'+supplyPick(old))+(old&&can('serviceEdit')&&!S.bookings.some(a=>a.serviceId===old.id)?'<div class="actions">'+b('Видалити послугу','delete-service',old.id,'danger')+'</div>':''))}
// «Що використовується»: лише коли облік витратників увімкнено.
const supplyPick=old=>S.supplyTracking&&can('supplyView')&&S.supplies?.length?field('Що використовується',select('supplyId',opt('','Не вказано',old?.supplyId||'')+S.supplies.map(x=>opt(x.id,x.name,old?.supplyId||'')).join('')),true):'';
forms['service']=(fd,next,id)=>{const name=String(fd.get('name')).trim(),staffIds=fd.getAll('eligible');if(!name||!staffIds.length)throw Error('Вкажіть назву і принаймні одного майстра.');const v={id:id||C.id(),name,duration:Number(fd.get('duration')),price:Number(fd.get('price')),staffIds};const image=String(fd.get('image')||''),x=id?Object.assign(find(next.services,id),v):v;if(image)x.image=image;else delete x.image;readCardFields(x,fd,next.serviceFields);if(window.SalonServer){if(fd.has('online'))delete x.noOnline;else x.noOnline=true}if(fd.has('supplyId')){const supply=fd.get('supplyId');if(supply)x.supplyId=supply;else delete x.supplyId}if(!id)next.services.push(x)};
Object.assign(actions,{
 'drop-image':(_,btn)=>showImage(btn.closest('form'),''),
 'new-service':()=>serviceDialog(),
 'edit-service':v=>serviceDialog(find(S.services,v)),
 // Лише послугу без записів: історія візитів посилається на послугу.
 'delete-service':async v=>{if(!can('serviceEdit')||S.bookings.some(a=>a.serviceId===v))return;const n=clone(S);n.services=n.services.filter(x=>x.id!==v);const toast=await saveUndoable(n,[['services',v]],'Послугу видалено.');dlg.close();render();toast()}
});
document.addEventListener('input',e=>{if(e.target.name==='service-search'){serviceSearch=e.target.value;$('#service-list').innerHTML=serviceList()}});
document.addEventListener('change',async e=>{if(e.target.name!=='imageFile'||!e.target.files[0])return;const f=e.target.form;try{showImage(f,await shrinkImage(e.target.files[0]));err(f,'')}catch(x){err(f,x.message)}e.target.value=''});
// Filtering only hides masters: hidden checkboxes stay checked and are saved.
document.addEventListener('input',e=>{if(e.target.name!=='eligible-search')return;const q=e.target.value.trim().toLowerCase(),all=[...e.target.closest('fieldset').querySelectorAll('.checklist label')];for(const l of all)l.hidden=!l.textContent.toLowerCase().includes(q);$('#eligible-none').hidden=all.some(l=>!l.hidden)});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.name==='eligible-search')e.preventDefault()});

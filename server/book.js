'use strict';
// Сторінка клієнта: працює лише з /api/book. Тексти з сервера вставляються тільки як текст.
(()=>{
const $=id=>document.getElementById(id),form=$('form'),store='salon-book-done';
const el=(tag,props={},...kids)=>{const e=Object.assign(document.createElement(tag),props);e.append(...kids);return e};
const newKey=()=>[...crypto.getRandomValues(new Uint8Array(16))].map(n=>n.toString(16).padStart(2,'0')).join('');
const parts={'':'Будь-коли',morning:'Зранку',day:'Вдень',evening:'Увечері'};
const showDate=d=>new Date(d+'T12:00:00').toLocaleDateString('uk-UA',{weekday:'short',day:'numeric',month:'long'});
let catalog,pick={service:null,staff:'',time:'',part:''},key=newKey(),asked=0;

async function api(url,body){
 const r=await fetch(url,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:undefined);
 const j=await r.json().catch(()=>({}));
 if(!r.ok)throw Object.assign(Error(j.error||'Не вдалося виконати запит.'),{status:r.status,field:j.field});
 return j;
}
const service=()=>catalog.services.find(v=>v.id===pick.service);
const master=()=>catalog.staff.find(m=>m.id===pick.staff);
const isBooking=()=>Boolean(service()&&master()&&$('date').value&&pick.time);

function pressable(cls,on,click,...kids){const b=el('button',{type:'button',className:cls},...kids);b.setAttribute('aria-pressed',on);b.addEventListener('click',click);return b}
// Після перемальовування фокус лишається на тій самій кнопці: форма проходиться з клавіатури.
function fill(box,buttons){const i=[...box.children].indexOf(document.activeElement);box.replaceChildren(...buttons);if(i>=0)box.children[Math.min(i,buttons.length-1)]?.focus()}
function drawChoices(){
 const list=catalog.services.filter(v=>!pick.staff||v.staffIds.includes(pick.staff));
 fill($('services'),[...list,{id:'',name:'Не знаю, порадьте'}].map(v=>pressable('option',v.id===pick.service,()=>choose('service',v.id),
  ...(v.image?[el('img',{src:v.image,alt:''})]:[]),
  el('span',{},v.name,...(v.duration?[el('small',{textContent:v.duration+' хв'})]:[])),
  ...(v.price===undefined?[]:[el('b',{textContent:v.price.toLocaleString('uk-UA')+' грн'})]))));
 const s=service();
 fill($('staff'),[{id:'',name:'Будь-який'},...catalog.staff.filter(m=>!s||s.staffIds.includes(m.id))].map(m=>pressable('chip',m.id===pick.staff,()=>choose('staff',m.id),m.name)));
}
function choose(what,id){
 pick[what]=id;pick.time='';
 if(what==='service'&&service()&&pick.staff&&!service().staffIds.includes(pick.staff))pick.staff='';
 // Якщо послугу робить лише один майстер, окремо обирати нема кого.
 if(what==='service'&&service()?.staffIds.length===1)pick.staff=service().staffIds[0];
 drawChoices();drawTimes();
}
// Найближчі два тижні одним дотиком; дальші дати вибирають у полі нижче.
function drawDays(){
 const list=[],date=$('date').value;
 for(let i=0;i<14;i++){
  const x=new Date(catalog.first+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+i);const d=x.toISOString().slice(0,10);if(d>catalog.last)break;
  const at=new Date(d+'T12:00:00');
  list.push(pressable('chip day',d===date,()=>setDate(d===$('date').value?'':d),el('small',{textContent:at.toLocaleDateString('uk-UA',{weekday:'short'})}),el('span',{textContent:at.toLocaleDateString('uk-UA',{day:'numeric',month:'short'})})));
 }
 fill($('days'),list);
 // Дата поза двома тижнями не має кнопки: поле лишається відкритим.
 if(date&&!$('days').querySelector('[aria-pressed=true]'))$('other').open=true;
}
function setDate(d){$('date').value=d;pick.time='';$('err-date').textContent='';drawDays();drawTimes()}
function setTime(time){pick.time=pick.time===time?'':time;for(const b of $('times').querySelectorAll('[data-time]'))b.setAttribute('aria-pressed',b.dataset.time===pick.time);$('err-time').textContent='';summary()}
// Час показується, коли відомі послуга, майстер і дата; інакше клієнт обирає частину дня.
async function drawTimes(){
 const turn=++asked,date=$('date').value,hint=$('when-hint'),box=$('times');
 $('err-time').textContent='';
 if(!service()||!master()){
  pick.time='';
  hint.textContent=service()||master()?'Виберіть '+(service()?'конкретного майстра':'послугу')+', щоб побачити вільний час. Або вкажіть, коли зручно.':'Коли вам зручно?';
  fill(box,Object.entries(parts).map(([v,t])=>pressable('chip',v===pick.part,()=>{pick.part=v;drawTimes()},t)));
  return summary();
 }
 summary();
 if(!date){box.replaceChildren();hint.textContent='Виберіть дату, щоб побачити вільний час.';return}
 hint.textContent='Шукаємо вільний час…';box.replaceChildren();
 try{
  const r=await api('/api/book/slots?'+new URLSearchParams({service:pick.service,staff:pick.staff,date}));
  if(turn!==asked)return;
  if(r.times.length){
   hint.textContent='Виберіть час. Без часу це буде заявка.';
   const chip=t=>{const b=pressable('chip',t===pick.time,()=>setTime(t),t);b.dataset.time=t;return b};
   box.replaceChildren(...[['Ранок','00','12'],['День','12','17'],['Вечір','17','24']].flatMap(([title,from,to])=>{const list=r.times.filter(t=>t>=from&&t<to);return list.length?[el('div',{className:'group'},el('p',{className:'hint',textContent:title}),el('div',{className:'times'},...list.map(chip)))]:[]}));
   if(!r.times.includes(pick.time))pick.time='';
  }else{
   pick.time='';
   hint.textContent=r.nearest.length?'На цю дату вільного часу немає. Найближче:':'Вільного часу найближчими днями немає. Залиште заявку — салон зв’яжеться з вами.';
   box.replaceChildren(...r.nearest.map(x=>{const b=el('button',{type:'button',className:'chip',textContent:showDate(x.date)+', '+x.time});b.addEventListener('click',async()=>{$('date').value=x.date;pick.time=x.time;drawDays();await drawTimes();$('times').querySelector('[aria-pressed=true]')?.focus()});return b}));
  }
 }catch(e){if(turn===asked)hint.textContent=e.message}
 summary();
}
function summary(){
 const s=service(),date=$('date').value,rows=[['Послуга',s?.name],['Майстер',master()?.name],['Дата',date&&showDate(date)],['Час',pick.time||!(s&&master())&&pick.part&&parts[pick.part].toLowerCase()],['Ціна',s?.price!==undefined&&s.price.toLocaleString('uk-UA')+' грн']];
 $('summary').replaceChildren(...rows.filter(r=>r[1]).flatMap(([t,v])=>[el('dt',{textContent:t}),el('dd',{textContent:v})]));
 $('send').textContent=isBooking()?'Записатися':'Залишити заявку';
 const missing=[!s&&'послугу',!master()&&'майстра',!date&&'дату',!pick.time&&'час'].filter(Boolean);
 $('why').textContent=missing.length?'Щоб записатися одразу, виберіть '+missing.join(', ')+'. Без цього салон зв’яжеться з вами й підбере час.':'';
}
function fieldError(field,text){
 const box=$('err-'+field)||$('err-form'),input=$(field);
 box.textContent=text;
 if(input?.tagName==='INPUT'){input.setAttribute('aria-invalid',Boolean(text));if(text)input.focus()}else if(text)box.scrollIntoView({block:'center'});
}
function showDone(d){
 form.hidden=true;$('done').hidden=false;
 $('done-title').textContent=d.kind==='booking'?'Ви записані':'Заявку прийнято';
 $('done-text').textContent=d.text;
}
form.addEventListener('submit',async e=>{
 e.preventDefault();
 for(const f of ['name','phone','date','time','form'])fieldError(f,'');
 const name=$('name').value.trim(),phone=$('phone').value.trim(),digits=phone.replace(/\D/g,'').length;
 if(!/\p{L}/u.test(name))return fieldError('name','Вкажіть ім’я.');
 if(!/^\+?[\d\s().-]+$/.test(phone)||digits<10||digits>15)return fieldError('phone','Вкажіть номер повністю, наприклад 067 123 45 67.');
 const date=$('date').value,full=isBooking();
 const body={key,name,phone,serviceId:pick.service,staffId:pick.staff,date,time:full?pick.time:'',part:full?'':pick.part,comment:$('comment').value,website:$('website').value};
 const text=full?'Ви записані на '+showDate(date)+' о '+pick.time+': '+service().name+', майстер '+master().name+'. Щоб змінити чи скасувати, зателефонуйте в салон.':'Ваша заявка: '+[service()?.name||'послугу порадить салон',master()&&'майстер '+master().name,date&&showDate(date),pick.part&&parts[pick.part].toLowerCase()].filter(Boolean).join(', ')+'. Салон зв’яжеться з вами.';
 $('send').disabled=true;
 try{
  const r=await api('/api/book',body),done={kind:r.kind,text};
  sessionStorage.setItem(store,JSON.stringify(done));showDone(done);$('done').focus();
 }catch(err){
  if(err.status===409){pick.time='';await drawTimes();fieldError('time',err.message)}
  else fieldError(err.field==='time'?'time':err.field||'form',err.status?err.message:'Немає зв’язку з салоном. Спробуйте ще раз.');
 }finally{$('send').disabled=false}
});
$('date').addEventListener('change',()=>setDate($('date').value));
for(const id of ['name','phone'])$(id).addEventListener('input',()=>fieldError(id,''));
$('again').addEventListener('click',()=>{sessionStorage.removeItem(store);location.reload()});

(async()=>{
 try{catalog=await api('/api/book')}catch(e){$('status').textContent=e.status===404?'Онлайн-запис недоступний.':e.message;return}
 const s=catalog.salon;
 if(s.name){$('salon').textContent=s.name;document.title=s.name+' — онлайн-запис'}
 if(s.phone)$('contacts').append(el('a',{href:'tel:'+s.phone.replace(/[^\d+]/g,''),textContent:s.phone.replace(/^\+380(\d\d)(\d{3})(\d\d)(\d\d)$/,'+380 $1 $2 $3 $4')}));
 if(s.address)$('contacts').append(el('span',{textContent:(s.phone?' · ':'')+s.address}));
 $('status').textContent='';
 const done=sessionStorage.getItem(store);if(done)return showDone(JSON.parse(done));
 $('date').min=catalog.first;$('date').max=catalog.last;
 form.hidden=false;drawChoices();drawDays();drawTimes();
})();
})();

'use strict';
// Онлайн-запис: публічна частина без входу. Відповіді збираються лише з перелічених полів.
const C=require('../core.js');
const fail=(status,message,field)=>{throw Object.assign(Error(message),{status,field})};
const callUs='Не вдалося прийняти ще одне звернення з цього номера. Зателефонуйте в салон.';
const open=data=>{const o=C.onlineOf(data);if(!o.on)fail(404,'Онлайн-запис недоступний.');return o};

// Ліміти за адресою й на весь салон, окремо від лічильника входів.
const [perMinute,perHour,perDay]=(process.env.SALON_ONLINE_LIMITS||'60,5,50').split(',').map(Number);
const hits=new Map();
function recent(key,ms){const now=Date.now(),list=(hits.get(key)||[]).filter(t=>t>now-ms);hits.set(key,list);return list}
function limit(key,max,ms){if(recent(key,ms).length>=max)fail(429,'Забагато звернень. Спробуйте пізніше або зателефонуйте в салон.')}
const count=key=>hits.get(key).push(Date.now());
const sweep=setInterval(()=>{for(const [k,l] of hits)if(!l.some(t=>t>Date.now()-86400000))hits.delete(k)},3600000);sweep.unref();
function read(ip){limit('read|'+ip,perMinute,60000);count('read|'+ip)}
// Спроби з помилками мають окремий, ширший ліміт: виправлення друкарської помилки не блокує людину.
function attempt(ip){limit('try|'+ip,perHour*6,3600000);count('try|'+ip)}
function allowSend(ip){limit('send|'+ip,perHour,3600000);limit('day',perDay,86400000);return ()=>{count('send|'+ip);count('day')}}

function catalog(data){
 const o=open(data),services=C.onlineServices(data),b=C.onlineBounds(data),eligible=new Set(services.flatMap(v=>C.onlineMasters(data,v).map(m=>m.id)));
 return {salon:{name:data.salonName||'',phone:o.phone,address:o.address},first:b.first,last:b.last,prices:o.prices,
  services:services.map(v=>({id:v.id,name:v.name,duration:v.duration,...(o.prices?{price:v.price}:{}),...(v.image?{image:v.image}:{}),staffIds:C.onlineMasters(data,v).map(m=>m.id)})),
  staff:data.staff.filter(m=>eligible.has(m.id)).map(m=>({id:m.id,name:m.name}))};
}
// Послуга й майстер із запиту: лише доступні онлайн і сумісні між собою.
function choice(data,serviceId,staffId){
 let service,master;
 if(serviceId){service=C.onlineServices(data).find(v=>v.id===serviceId);if(!service)fail(422,'Ця послуга недоступна для онлайн-запису.','serviceId')}
 if(staffId){master=(service?C.onlineMasters(data,service):C.onlineServices(data).flatMap(v=>C.onlineMasters(data,v))).find(m=>m.id===staffId);if(!master)fail(422,'Цей майстер недоступний.','staffId')}
 return {service,master};
}
// Той самий порядок, що й у формі запису CRM.
const byPriority=(data,service)=>C.onlineMasters(data,service).sort((a,b)=>(a.priority||100)-(b.priority||100));
function slots(data,serviceId,staffId,date){
 open(data);
 const {service,master}=choice(data,serviceId,staffId);
 if(!service||!C.dateOK(date))fail(422,'Виберіть послугу й дату.');
 // Без майстра — об’єднання вільних годин усіх, хто робить послугу.
 const ids=(master?[master]:byPriority(data,service)).map(m=>m.id);
 const times=[...new Set(ids.flatMap(id=>C.onlineSlots(data,id,date,service.duration)))].sort((a,b)=>a-b).map(C.time);
 return {times,nearest:times.length?[]:C.onlineNearest(data,service.id,ids,date).map(x=>({date:x.date,time:C.time(x.start)}))};
}
const text=(v,max,field,label)=>{if(v===undefined||v==='')return '';if(typeof v!=='string'||v.trim().length>max)fail(422,label+': не більше '+max+' символів.',field);return v.trim()};
// Повертає {kind} і, якщо базу треба змінити, {data,note}. Повтор із тим самим key нічого не додає.
function submit(data,b){
 open(data);
 const full=b.serviceId&&b.date&&b.time,kind=full?'booking':'request';
 if(b.website)return {kind};
 if(typeof b.key!=='string'||!/^[a-f0-9]{32}$/.test(b.key))fail(400,'Оновіть сторінку й спробуйте ще раз.');
 // Ім’я призначеного майстра повертається, лише коли клієнт його не обирав.
 const reply=id=>b.staffId||!id?{kind}:{kind,master:data.staff.find(m=>m.id===id)?.name};
 const made=data.bookings.find(a=>a.id==='on-'+b.key);
 if(made)return reply(made.staffId);
 if((data.tasks||[]).some(x=>x.id==='rq-'+b.key))return {kind};
 const name=text(b.name,60,'name','Ім’я');if(!name||C.nameProblem(name))fail(422,'Вкажіть ім’я (хоча б одна літера).','name');
 const phone=C.tel(text(b.phone,40,'phone','Телефон')),digits=C.phone(phone);
 if(!/^\+?[\d\s().-]+$/.test(phone)||digits.length<10||digits.length>15)fail(422,'Вкажіть номер телефону повністю, наприклад 067 123 45 67.','phone');
 const comment=text(b.comment,200,'comment','Коментар'),{service,master}=choice(data,b.serviceId,b.staffId);
 const bounds=C.onlineBounds(data);
 if(b.date&&!(C.dateOK(b.date)&&b.date>=bounds.first&&b.date<=bounds.last))fail(422,'На цю дату онлайн записатися не можна.','date');
 if(b.part&&!Object.hasOwn(C.dayParts,b.part))fail(422,'Оберіть частину дня зі списку.','part');
 const next=structuredClone(data),today=C.dateKey(),client=next.clients.find(c=>C.phone(c.phone)===digits);
 let note,assigned;
 if(full){
  const start=C.min(b.time);
  assigned=(master?[master]:byPriority(data,service)).find(m=>C.onlineSlots(data,m.id,b.date,service.duration).includes(start));
  if(!assigned)fail(409,'Цей час щойно зайняли. Виберіть інший.','time');
  if(client&&next.bookings.filter(a=>a.online&&a.clientId===client.id&&C.active(a)&&a.date>=today).length>=2)fail(422,callUs);
  const clientId=client?.id||C.id();if(!client)next.clients.push({id:clientId,name,phone});
  next.bookings.push({id:'on-'+b.key,clientId,staffId:assigned.id,serviceId:service.id,date:b.date,start,status:'booked',duration:service.duration,serviceName:service.name,price:service.price,online:true,...(comment?{note:comment}:{}),...(client&&client.name.trim().toLowerCase()!==name.toLowerCase()?{onlineName:name}:{})});
  note='Онлайн: запис '+name+', '+b.date.slice(8)+'.'+b.date.slice(5,7)+' о '+C.time(start)+', майстер '+assigned.name;
 }else{
  const waiting=(next.tasks||[]).filter(x=>x.kind==='request'&&!x.done);
  if(waiting.length>=100||waiting.filter(x=>C.phone(x.phone)===digits).length>=2)fail(422,callUs);
  (next.tasks??=[]).push({id:'rq-'+b.key,date:today,at:new Date().toISOString(),kind:'request',name,phone,...(service?{serviceId:service.id}:{}),...(master?{staffId:master.id}:{}),...(b.date?{want:b.date}:{}),...(b.part?{part:b.part}:{}),...(comment?{comment}:{})});
  note='Онлайн: заявка від '+name;
 }
 if(!C.valid(next))fail(422,'Не вдалося прийняти звернення. Зателефонуйте в салон.');
 return {...reply(assigned?.id),data:next,note};
}
module.exports={read,attempt,allowSend,catalog,slots,submit};

'use strict';
const Core=(()=>{
const DAYS=['Пн','Вт','Ср','Чт','Пт','Сб','Нд'], statuses={booked:'Заплановано',confirmed:'Підтверджено',done:'Завершено',cancelled:'Скасовано',noshow:'Неявка'};
const dateKey=(d=new Date())=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const parseDate=k=>new Date(k+'T12:00:00');
const day=k=>(parseDate(k).getDay()+6)%7;
const add=(k,n)=>{const d=parseDate(k);d.setDate(d.getDate()+n);return dateKey(d)};
const id=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const min=s=>typeof s==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s)?Number(s.slice(0,2))*60+Number(s.slice(3)):NaN;
const time=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
const phone=s=>{let p=String(s??'').replace(/\D/g,'');return p.length===12&&p.startsWith('38')?p.slice(2):p};
// Єдиний вигляд +380XXXXXXXXX; нерозпізнане лишається як є. Ключ phone() при цьому не змінюється, тож дублі не з'являються.
const tel=s=>{const t=String(s??'').trim();if(!/^\+?[\d\s().-]+$/.test(t))return t;const d=t.replace(/\D/g,'');if(t[0]!=='+'&&/^0[1-9]\d{8}$/.test(d))return '+38'+d;if(/^380\d{9}$/.test(d))return '+'+d;return t[0]==='+'?'+'+d:t};
const telShow=s=>String(s??'').replace(/^\+380(\d\d)(\d{3})(\d\d)(\d\d)$/,'+380 $1 $2 $3 $4');
// Пошук за номером чи його хвостом; запит з літерами — це ім'я.
const phoneHas=(stored,q)=>{const d=String(q).replace(/\D/g,'');return !!d&&!/\p{L}/u.test(q)&&(phone(stored).includes(phone(q))||String(stored).replace(/\D/g,'').includes(d))};
const tidy=s=>{for(const k of ['clients','staff'])if(Array.isArray(s?.[k]))for(const x of s[k])if(typeof x?.phone==='string')x.phone=tel(x.phone);return s};
// Лише для нового чи зміненого імені: наявні картки valid() не блокує.
const nameProblem=n=>!String(n??'').trim()||/\p{L}/u.test(n)?'':'Ім’я має містити хоча б одну літеру.';
const noShows=(s,clientId)=>s.bookings.filter(a=>a.clientId===clientId&&a.status==='noshow').length;
const noShowLimitOf=s=>s.noShowLimit||2;
const dateOK=k=>typeof k==='string'&&/^\d{4}-\d\d-\d\d$/.test(k)&&dateKey(parseDate(k))===k;
const rangeOK=s=>s===null||!!s&&Number.isInteger(s.from)&&Number.isInteger(s.to)&&s.from>=0&&s.to<=1439&&s.to>s.from;
const shiftOK=s=>rangeOK(s)&&(s===null||s.pause===null||rangeOK(s.pause)&&s.pause.from>=s.from&&s.pause.to<=s.to&&s.pause.to-s.pause.from<s.to-s.from);
const overlaps=(a,b)=>a.from<b.to&&b.from<a.to;
// Причина разової зміни; відпустка й лікарняний завжди означають вихідний.
const absences={vacation:'Відпустка',sick:'Лікарняний',other:'Інше'};
const absenceOf=(s,staffId,d)=>absences[s.staff.find(x=>x.id===staffId)?.reasons?.[d]]||'';
const span=(from,to)=>{const out=[];for(let d=from;d<=to&&out.length<=366;d=add(d,1))out.push(d);return out};
// Значення видалених власних полів прибираються; клієнт і сервер роблять це однаково.
const pruneCard=(x,defs)=>{if(!x.fields)return x;const keep=Object.entries(x.fields).filter(([k])=>defs?.some(d=>d.id===k));if(keep.length===Object.keys(x.fields).length)return x;const y={...x};if(keep.length)y.fields=Object.fromEntries(keep);else delete y.fields;return y};
const pruneFields=s=>({...s,staff:s.staff.map(x=>pruneCard(x,s.staffFields)),services:s.services.map(x=>pruneCard(x,s.serviceFields))});
// Мініатюра послуги лежить у самих даних, тому розмір обмежений.
const imageMax=40000, imageOK=v=>typeof v==='string'&&v.length<=imageMax&&/^data:image\/jpeg;base64,[A-Za-z0-9+\/]+={0,2}$/.test(v);
const roles={master:'Майстер',admin:'Адміністратор',cleaner:'Прибиральник'};
const bookable=v=>(v.role||'master')==='master';
const defaultShift=()=>({days:[true,true,true,true,true,false,false],from:540,to:1080,pause:{from:780,to:840}});
const shiftOf=s=>s.shift||defaultShift();
const shiftMinutes=x=>x.to-x.from-(x.pause?x.pause.to-x.pause.from:0);
const active=a=>a.status==='booked'||a.status==='confirmed';
const occupies=a=>active(a)||a.status==='done';
const row=(from,to,pause=null)=>({from,to,pause});
const staffShift=(s,staffId,d)=>{
 const v=s.staff.find(x=>x.id===staffId);if(!v||v.left&&d>v.left)return null;
 return Object.hasOwn(v.overrides,d)?v.overrides[d]:v.week[day(d)];
};
const venue=(s,d)=>s.hours[day(d)];
const segments=(s,staffId,d)=>{
 const h=venue(s,d),w=staffShift(s,staffId,d);if(!h||!w)return [];
 const start=Math.max(h.from,w.from),end=Math.min(h.to,w.to);if(start>=end)return [];
 return w.pause&&overlaps({from:start,to:end},w.pause)?[{from:start,to:Math.min(end,w.pause.from)},{from:Math.max(start,w.pause.to),to:end}].filter(x=>x.from<x.to):[{from:start,to:end}];
};
const interval=a=>({from:a.start,to:a.start+a.duration});
const slotProblem=(s,a,checkOther=true)=>{
 if(!dateOK(a.date)||!Number.isInteger(a.start)||!Number.isInteger(a.duration)||a.duration<5||a.start<0||a.start+a.duration>1440)return 'Вкажіть коректні дату, час і тривалість.';
 const i=interval(a),h=venue(s,a.date),w=staffShift(s,a.staffId,a.date);
 if(!h||i.from<h.from||i.to>h.to)return 'Послуга не вміщується у години роботи салону.';
 if(!w||i.from<w.from||i.to>w.to)return 'Послуга не вміщується у зміну майстра.';
 if(w.pause&&overlaps(i,w.pause))return 'Цей час перетинається з перервою майстра.';
 if(checkOther&&s.bookings.some(b=>b.id!==a.id&&b.date===a.date&&b.staffId===a.staffId&&occupies(b)&&overlaps(i,interval(b))))return 'На цей час у майстра вже є запис.';
 return '';
};
const loadFor=(s,m,d)=>{
 const seg=segments(s,m,d);
 const cap=seg.reduce((n,x)=>n+x.to-x.from,0);
 const used=s.bookings.filter(x=>x.staffId===m&&x.date===d&&occupies(x)).reduce((n,a)=>n+seg.reduce((q,w)=>q+Math.max(0,Math.min(w.to,a.start+a.duration)-Math.max(w.from,a.start)),0),0);
 return {cap,used,percent:cap?Math.round(used*100/cap):null};
};
// Нові місця записів перевіряються разом, тому обмін не впирається в самого себе.
const moveProblem=(s,list)=>{
 const next={...s,bookings:s.bookings.map(b=>list.find(x=>x.id===b.id)||b)};
 for(const a of list){
  const old=s.bookings.find(b=>b.id===a.id);if(!old||!active(old))return 'Переносити можна лише заплановані записи.';
  if(old.staffId!==a.staffId&&!s.services.find(v=>v.id===a.serviceId)?.staffIds.includes(a.staffId))return 'Майстер не виконує цю послугу.';
  const p=slotProblem(next,a);if(p)return p;
 }
 return '';
};
const why=(s,a)=>{
 const h=venue(s,a.date),w=staffShift(s,a.staffId,a.date),i=interval(a),span=r=>time(r.from)+'–'+time(r.to);
 if(!h)return 'салон зачинено';
 if(i.from<h.from||i.to>h.to)return 'салон зачинено, працює '+span(h);
 if(!w)return 'майстер не працює';
 if(i.from<w.from||i.to>w.to)return 'поза зміною, зміна '+span(w);
 if(w.pause&&overlaps(i,w.pause))return 'перерва '+span(w.pause);
 const busy=s.bookings.find(b=>b.id!==a.id&&b.date===a.date&&b.staffId===a.staffId&&occupies(b)&&overlaps(i,interval(b)));
 return busy?'запис '+span(interval(busy)):'';
};
const free=(s,m,d,length)=>segments(s,m,d).flatMap(w=>{const out=[];for(let n=Math.ceil(w.from/15)*15;n+length<=w.to;n+=15)if(!slotProblem(s,{staffId:m,date:d,start:n,duration:length}))out.push(n);return out});
// Найближчі вільні варіанти: ids у порядку пріоритету, after відсікає минулий час першого дня.
const nearestFree=(s,serviceId,ids,date,after=0,count=3)=>{
 const v=s.services.find(x=>x.id===serviceId),out=[];
 for(let i=0;v&&i<30&&out.length<count;i++){
  const d=add(date,i),all=ids.flatMap(staffId=>free(s,staffId,d,v.duration).filter(n=>i||n>=after).map(start=>({staffId,date:d,start}))).sort((a,b)=>a.start-b.start);
  // Один варіант на час, а в одного майстра без накладання: три різні пропозиції, а не крок у 15 хвилин.
  for(const x of all)if(out.length<count&&!out.some(o=>o.date===d&&(o.start===x.start||o.staffId===x.staffId&&Math.abs(o.start-x.start)<v.duration)))out.push(x);
 }
 return out;
};
// Онлайн-запис: відсутні налаштування означають «вимкнено / типово».
const onlineOf=s=>({on:false,days:30,lead:2,prices:true,phone:'',address:'',...s.online});
const onlineMaster=(m,now)=>bookable(m)&&!m.hidden&&!(m.left&&m.left<dateKey(now));
const onlineMasters=(s,v,now=new Date())=>s.staff.filter(m=>onlineMaster(m,now)&&v.staffIds.includes(m.id));
const onlineServices=(s,now=new Date())=>s.services.filter(v=>!v.noOnline&&onlineMasters(s,v,now).length);
// Перша й остання доступні дати та хвилини першої: рахується за годинником сервера.
const onlineBounds=(s,now=new Date())=>{const o=onlineOf(s),from=new Date(now.getTime()+o.lead*3600000);return {first:dateKey(from),after:from.getHours()*60+from.getMinutes()+(from.getSeconds()?1:0),last:add(dateKey(now),o.days)}};
const onlineSlots=(s,staffId,date,length,now=new Date())=>{const b=onlineBounds(s,now);return date<b.first||date>b.last?[]:free(s,staffId,date,length).filter(n=>date>b.first||n>=b.after)};
const onlineNearest=(s,serviceId,staffId,date,now=new Date())=>{const b=onlineBounds(s,now),start=date>b.first?date:b.first;return nearestFree(s,serviceId,[staffId],start,start===b.first?b.after:0).filter(x=>x.date<=b.last)};
const dayParts={morning:'зранку',day:'вдень',evening:'увечері'};
// Неузгоджені: не вміщаються в графік або накладаються на інший запис майстра.
const impacted=(s,now=dateKey())=>s.bookings.filter(a=>active(a)&&a.date>=now&&slotProblem(s,a));
// Повторювані записи: дати серії рахуються від першої, тож місячна не «сповзає».
const seriesMax=12;
const seriesDates=(date,every,unit,count)=>Array.from({length:count},(_,i)=>unit==='month'?addMonths(date,every*i):add(date,every*i*(unit==='week'?7:1)));
const reason=(s,a)=>{if(!venue(s,a.date))return 'Салон у цей день зачинено.';if(!staffShift(s,a.staffId,a.date))return 'Співробітник у цей день не працює.';return slotProblem(s,a)};
const nearest=(list,at)=>list.slice().sort((x,y)=>Math.abs(x-at)-Math.abs(y-at))[0];
const suggest=(s,a,now=dateKey())=>{
 const v=s.services.find(x=>x.id===a.serviceId),others=[],days=[];
 for(const m of s.staff.filter(x=>bookable(x)&&x.id!==a.staffId&&v?.staffIds.includes(x.id))){const n=nearest(free(s,m.id,a.date,a.duration),a.start);if(n!==undefined)others.push({staffId:m.id,name:m.name,date:a.date,start:n})}
 for(let i=1;i<=21&&days.length<3;i++){const d=add(a.date,i);if(d<now)continue;const n=nearest(free(s,a.staffId,d,a.duration),a.start);if(n!==undefined)days.push({date:d,start:n})}
 return {others:others.sort((x,y)=>Math.abs(x.start-a.start)-Math.abs(y.start-a.start)).slice(0,3),days};
};
const conflicts=(s,now=dateKey())=>impacted(s,now).sort((x,y)=>x.date.localeCompare(y.date)||x.start-y.start).map(a=>({booking:a,reason:reason(s,a),...suggest(s,a,now)}));
// День народження: 'MM-DD' або 'РРРР-MM-DD'; 2000 рік високосний, тож 29.02 приймається.
const birthdayOK=v=>typeof v==='string'&&/^((19|20)\d\d-)?\d\d-\d\d$/.test(v)&&dateOK(v.length===5?'2000-'+v:v);
// '' — порожньо, null — не дата.
const birthdayParse=t=>{const s=String(t??'').trim();if(!s)return '';const m=/^(\d{1,2})[./-](\d{1,2})(?:[./-](\d{4}))?$/.exec(s);if(!m)return null;const v=(m[3]?m[3]+'-':'')+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');return birthdayOK(v)?v:null};
const birthdayShow=v=>v?v.slice(-2)+'.'+v.slice(-5,-3)+(v.length>5?'.'+v.slice(0,4):''):'';
// Сьогодні й завтра, без уже закритих; 29.02 у звичайний рік вітають 28.02.
const birthdays=(s,now=dateKey())=>{
 const closed=new Set((s.tasks||[]).map(x=>x.id)),people=[...s.clients.filter(c=>!c.archived).map(p=>['client',p]),...s.staff.filter(m=>!m.left).map(p=>['staff',p])];
 return [now,add(now,1)].flatMap(date=>people.filter(([,p])=>{const md=p.birthday?.slice(-5);return md===date.slice(5)||md==='02-29'&&date.slice(5)==='02-28'&&!dateOK(date.slice(0,4)+'-02-29')}).map(([kind,person])=>({key:'bd-'+person.id+'-'+date.slice(0,4),kind,person,date}))).filter(x=>!closed.has(x.key));
};
// Права ролей доступу. Власник завжди має все й у списку ролей відсутній.
const permKeys=['bookView','bookEdit','bookCancel','bookOwn','clientView','clientEdit','tagView','teamView','teamEdit','serviceView','serviceEdit','economy','mailing','certView','certEdit','supplyView','supplyEdit','fieldEdit'];
const permNeeds={bookEdit:'bookView',bookCancel:'bookView',clientEdit:'clientView',tagView:'clientView',teamEdit:'teamView',serviceEdit:'serviceView',mailing:'clientView',certEdit:'certView',supplyEdit:'supplyView'};
const role=(id,name,on)=>({id,name,perms:Object.fromEntries(permKeys.map(k=>[k,on.includes(k)]))});
const defaultRoles=()=>[role('admin','Адміністратор',['bookView','bookEdit','bookCancel','clientView','clientEdit','tagView','certView','certEdit','supplyView','supplyEdit','fieldEdit']),role('master','Майстер',['bookView','bookOwn','supplyView','supplyEdit']),role('cleaner','Прибиральник',[])];
const validRoles=l=>Array.isArray(l)&&l.length<=30&&['admin','master'].every(id=>l.some(r=>r?.id===id))&&new Set(l.map(r=>r?.id)).size===l.length&&new Set(l.map(r=>String(r?.name).trim().toLowerCase())).size===l.length&&l.every(r=>r&&/^[\w-]{1,100}$/.test(r.id)&&r.id!=='owner'&&typeof r.name==='string'&&r.name.trim()&&r.name.length<=40&&r.name.trim().toLowerCase()!=='власник'&&r.perms&&Object.keys(r.perms).every(k=>permKeys.includes(k))&&permKeys.every(k=>typeof r.perms[k]==='boolean')&&Object.entries(permNeeds).every(([k,v])=>!r.perms[k]||r.perms[v]));
const empty=()=>({version:1,demo:false,shift:defaultShift(),hours:Array.from({length:7},(_,i)=>i<6?row(540,1140):null),staff:[],clients:[],services:[],bookings:[],expenses:[]});
const money=n=>Math.round(n*100)/100;
// Ціна запису лишається за прайсом; у виторг і зарплату йде сума після знижки.
const payMethods={cash:'Готівка',card:'Картка',cert:'Сертифікат'};
const discountOf=a=>{const d=a.discount;return d?money(d.type==='pct'?a.price*d.value/100:d.value):0};
const due=a=>money(a.price-discountOf(a));
const discountOK=a=>(a.pay===undefined||Object.hasOwn(payMethods,a.pay))&&(a.discount===undefined||['sum','pct'].includes(a.discount?.type)&&Number.isFinite(a.discount.value)&&a.discount.value>0&&(a.discount.type!=='pct'||a.discount.value<=100)&&discountOf(a)<=a.price);
// Виторг візиту: оплачене сертифікатом уже пораховане в день оплати самого сертифіката.
const cashOf=a=>a.pay==='cert'?money(Math.max(0,due(a)-(a.certSum??due(a)))):due(a);
const certSold=(s,from,to)=>money((s.certificates||[]).reduce((n,c)=>n+(c.paid&&!c.cancelled?.refund&&c.paid.date>=from&&c.paid.date<=to?c.paid.sum:0),0));
const takings=(s,from,to)=>money(s.bookings.reduce((n,a)=>n+(a.status==='done'&&a.date>=from&&a.date<=to?cashOf(a):0),0)+certSold(s,from,to));
const monthOf=k=>k.slice(0,7);
const monthShift=(m,n)=>{const d=new Date(Number(m.slice(0,4)),Number(m.slice(5))-1+n,1,12);return dateKey(d).slice(0,7)};
const monthDays=m=>{const out=[];for(let d=m+'-01';d.startsWith(m);d=add(d,1))out.push(d);return out};
const categories=['Оренда','Матеріали','Комунальні','Реклама','Податки','Інше'];
// payHistory: попередні ставки, кожна діяла по дату to включно; поточні rate і percent діють після останньої.
const payAt=(v,d)=>v.payHistory?.find(h=>d<=h.to)||v;
// Зміна діє з сьогодні, минулі дні лишаються за старими значеннями. Перше заповнення (було 0 і 0) діє на весь час.
const keepRates=(old,v,now=dateKey())=>{
 const {payHistory,...rest}=v,list=[...(old.payHistory||[])],rate=old.rate||0,percent=old.percent||0,to=add(now,-1);
 if((rate!==(v.rate||0)||percent!==(v.percent||0))&&(rate||percent||list.length)&&!(list.at(-1)?.to>=to))list.push({to,rate,percent});
 return list.length?{...rest,payHistory:list}:rest;
};
// weekHistory і hoursHistory: так само для тижневого графіка й годин салону, щоб зміна не перераховувала минулі зарплати.
const keepSchedule=(old,v,key,now=dateKey())=>{
 const name=key+'History',{[name]:sent,...rest}=v,list=[...(old[name]||[])],to=add(now,-1);
 if(JSON.stringify(old[key])!==JSON.stringify(v[key])&&!(list.at(-1)?.to>=to))list.push({to,[key]:old[key]});
 return list.length?{...rest,[name]:list}:rest;
};
const scheduleAt=(x,key,d)=>x[key+'History']?.find(h=>d<=h.to)?.[key]||x[key];
// Зарплата = години за графіком × ставка + відсоток від завершених послуг. Години рахуємо до сьогодні включно.
const workMinutes=(now,v,d)=>{const s={...now,hours:scheduleAt(now,'hours',d),staff:[{...v,week:scheduleAt(v,'week',d)}]};if(bookable(v))return segments(s,v.id,d).reduce((q,w)=>q+w.to-w.from,0);const w=staffShift(s,v.id,d);return w?w.to-w.from-(w.pause?w.pause.to-w.pause.from:0):0};
// Години, ставки й частки працівника за перелік днів і його завершені записи.
const payFor=(s,v,days,mine)=>{
 let minutes=0,paid=0,earned=0;const rates=new Set(),percents=new Set(),by=new Map();
 for(const d of days){const w=workMinutes(s,v,d);if(!w)continue;const r=payAt(v,d).rate||0;minutes+=w;paid+=w*r;rates.add(r)}
 for(const a of mine){const p=payAt(v,a.date).percent||0,r=by.get(a.serviceName)||{name:a.serviceName,count:0,sum:0,share:0};percents.add(p);earned+=due(a)*p;r.count++;r.sum=money(r.sum+due(a));r.share+=due(a)*p/100;by.set(a.serviceName,r)}
 return {minutes,paid,earned,rates,percents,by};
};
// cap: рахувати лише до цієї дати включно (порівняння «за ті самі дні»).
const econ=(s,m,now=dateKey(),cap='9999')=>{
 const days=monthDays(m).filter(d=>d<=now);
 const inMonth=s.bookings.filter(a=>a.date.startsWith(m));
 const done=inMonth.filter(a=>a.status==='done'&&a.date<=cap);
 const pending=inMonth.filter(a=>active(a)&&a.date<now).length;
 const staff=s.staff.filter(v=>!v.left||monthOf(v.left)>=m||done.some(a=>a.staffId===v.id)).map(v=>{
  const mine=done.filter(a=>a.staffId===v.id),{minutes,paid,earned,rates,percents,by}=payFor(s,v,days,mine);
  const services=[...by.values()].map(r=>({...r,share:money(r.share)})).sort((a,b)=>b.sum-a.sum);
  const last=days.at(-1)||m+'-01';
  const rate=rates.size?[...rates][0]:payAt(v,last).rate||0,percent=percents.size?[...percents][0]:payAt(v,last).percent||0;
  const revenue=money(mine.reduce((n,a)=>n+due(a),0)),base=money(paid/60),share=money(earned/100);
  const sh=shiftOf(s),norm=days.reduce((n,d)=>n+(sh.days[day(d)]?shiftMinutes(sh):0),0);
  const busy=mine.reduce((n,a)=>n+a.duration,0);
  return {id:v.id,name:v.name,role:v.role||'master',paid:(s.payouts||[]).some(p=>p.staffId===v.id&&p.month===m),norm,color:v.color,minutes,rate,percent,rateMixed:rates.size>1,percentMixed:percents.size>1,count:mine.length,revenue,base,share,pay:money(base+share),services,busy,load:minutes?Math.min(100,Math.round(busy*100/minutes)):null,avg:mine.length?money(revenue/mine.length):0,perHour:minutes?money(revenue/(minutes/60)):0};
 });
 const by=new Map();for(const a of done){const r=by.get(a.serviceName)||{name:a.serviceName,count:0,sum:0};r.count++;r.sum=money(r.sum+due(a));by.set(a.serviceName,r)}
 const services=[...by.values()].sort((a,b)=>b.count-a.count||b.sum-a.sum);
 const again=x=>({...x,date:m+'-'+String(Math.min(Number(x.date.slice(8)),monthDays(m).length)).padStart(2,'0'),again:true});
 const expenses=(s.expenses||[]).flatMap(x=>x.date.startsWith(m)?[x]:x.repeat&&x.date<m?[again(x)]:[]).filter(x=>x.date<=cap).sort((a,b)=>b.date.localeCompare(a.date));
 const cat=new Map();for(const x of expenses)cat.set(x.category,money((cat.get(x.category)||0)+x.amount));
 // work: вартість виконаних послуг (з неї частки послуг і зарплата); revenue: гроші салону.
 const work=money(done.reduce((n,a)=>n+due(a),0)),sold=certSold(s,m+'-01',cap<m+'-31'?cap:m+'-31'),covered=money(work-done.reduce((n,a)=>n+cashOf(a),0)),revenue=money(work-covered+sold),salaries=money(staff.reduce((n,x)=>n+x.pay,0)),spent=money(expenses.reduce((n,x)=>n+x.amount,0));
 return {staff,services,expenses,categories:[...cat].map(([name,sum])=>({name,sum})).sort((a,b)=>b.sum-a.sum),pending,count:done.length,work,sold,covered,revenue,salaries,spent,profit:money(revenue-salaries-spent)};
};
// Звіт за довільний період; години й зарплата рахуються тією ж payFor, що й в «Економіці».
const reportMaxDays=366;
const report=(s,from,to,now=dateKey())=>{
 const all=[];for(let d=from;d<=to&&all.length<reportMaxDays;d=add(d,1))all.push(d);
 const days=all.filter(d=>d<=now),within=s.bookings.filter(a=>a.date>=from&&a.date<=to),done=within.filter(a=>a.status==='done'),past=within.filter(a=>a.date<=now);
 const share=st=>past.length?Math.round(past.filter(a=>a.status===st).length*100/past.length):0;
 const before=new Set(s.bookings.filter(a=>a.status==='done'&&a.date<from).map(a=>a.clientId)),seen=[...new Set(done.map(a=>a.clientId))];
 const staff=s.staff.map(v=>{
  const mine=done.filter(a=>a.staffId===v.id),x=payFor(s,v,v.left?days.filter(d=>d<=v.left):days,mine),end=all.at(-1)||from;
  const rates=x.rates.size?[...x.rates]:[payAt(v,end).rate||0],percents=x.percents.size?[...x.percents]:[payAt(v,end).percent||0],base=money(x.paid/60),part=money(x.earned/100);
  return {id:v.id,name:v.name,role:v.role||'master',minutes:x.minutes,rates,percents,count:mine.length,revenue:money(mine.reduce((n,a)=>n+due(a),0)),base,share:part,pay:money(base+part)};
 }).filter(x=>x.count||x.minutes&&(x.pay||!s.staff.find(v=>v.id===x.id).left));
 const by=new Map();for(const a of done){const r=by.get(a.serviceName)||{name:a.serviceName,count:0,sum:0};r.count++;r.sum=money(r.sum+due(a));by.set(a.serviceName,r)}
 const work=money(done.reduce((n,a)=>n+due(a),0));
 return {from,to,revenue:takings(s,from,to),visits:done.length,avg:done.length?money(work/done.length):0,noshow:share('noshow'),cancelled:share('cancelled'),newClients:seen.filter(c=>!before.has(c)).length,repeatClients:seen.filter(c=>before.has(c)).length,staff,services:[...by.values()].sort((a,b)=>b.sum-a.sum),days:all.map(date=>({date,revenue:takings(s,date,date)}))};
};
// Excel з українськими налаштуваннями: BOM, «;» і десяткова кома. Текст, схожий на формулу, стає звичайним.
const csvCell=v=>{let t=typeof v==='number'?String(v).replace('.',','):String(v??'');if(typeof v!=='number'&&/^[=+\-@\t\r]/.test(t))t="'"+t;return /[";\n\r]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t};
const reportCSV=r=>'\ufeff'+[['Звіт за період',r.from,r.to],[],['Виторг, грн',r.revenue],['Візити',r.visits],['Середній чек, грн',r.avg],['Неявки, %',r.noshow],['Скасування, %',r.cancelled],['Нові клієнти',r.newClients],['Повторні клієнти',r.repeatClients],[],['Співробітник','Години','Ставка, грн/год','Відсоток','Візити','Виторг, грн','За години, грн','За послуги, грн','До виплати, грн'],...r.staff.map(x=>[x.name,money(x.minutes/60),x.rates.join(' / '),x.percents.join(' / '),x.count,x.revenue,x.base,x.share,x.pay]),[],['Послуга','Виконано','Сума, грн'],...r.services.map(x=>[x.name,x.count,x.sum]),[],['Дата','Виторг, грн'],...r.days.map(x=>[x.date,x.revenue])].map(l=>l.map(csvCell).join(';')).join('\r\n');
// Витратники: лічильник рахує завершені візити з прив’язаних послуг, починаючи з дня «Купили нову».
const supplyVisits=(s,id,from,to='9999')=>{const ids=new Set(s.services.filter(v=>v.supplyId===id).map(v=>v.id));return s.bookings.filter(a=>a.status==='done'&&a.date>=from&&a.date<=to&&ids.has(a.serviceId)).length};
// base: візити дня покупки, зроблені до неї.
const supplyUsed=(s,x)=>x.since?Math.max(0,supplyVisits(s,x.id,x.since)-(x.base||0)):0;
const supplyThresholdOf=s=>s.supplyThreshold||75;
const supplyLimit=(s,x)=>Math.max(1,Math.ceil(x.uses*supplyThresholdOf(s)/100),x.snooze||0);
const sample=(d=dateKey())=>{
 const s=empty();s.demo=true;if(!s.hours[day(d)])s.hours[day(d)]=row(540,1140);
 const week=(from,to,pause,off)=>Array.from({length:7},(_,i)=>off.includes(i)?null:row(from,to,pause));
 s.staff=[{id:'ma',name:'Марія Левчук',color:'#276958',week:week(540,1080,row(780,840),[5,6]),overrides:{}},{id:'ol',name:'Олена Бойко',color:'#7d56a5',week:week(600,1140,row(840,900),[0,6]),overrides:{}},{id:'iv',name:'Іван Савчук',color:'#a75538',week:week(660,1140,row(900,960),[0,1]),overrides:{}},{id:'ad',name:'Софія Мельник',role:'admin',color:'#2f6f9f',week:week(540,1080,row(780,840),[5,6]),overrides:{}},{id:'cl',name:'Галина Ткач',role:'cleaner',color:'#8a7a2f',week:week(1080,1200,null,[5,6]),overrides:{}}];
 s.staff.forEach((m,i)=>m.phone='000 000 01 0'+i);
 for(const m of s.staff)if(bookable(m)&&!m.week[day(d)])m.overrides[d]={...m.week.find(Boolean)};
 s.services=[{id:'classic',name:'Класичний масаж',duration:60,price:950,staffIds:['ma','ol','iv']},{id:'back',name:'Масаж спини',duration:45,price:700,staffIds:['ma','iv']},{id:'relax',name:'Релакс-масаж',duration:90,price:1350,staffIds:['ol','ma']}];
 s.clients=[{id:'n1',name:'Анна К.',phone:'000 000 00 01'},{id:'n2',name:'Олег М.',phone:'000 000 00 02'},{id:'n3',name:'Ірина С.',phone:'000 000 00 03'},{id:'n4',name:'Тетяна П.',phone:'000 000 00 04'}];
 s.bookings=[['n1','ma','classic',600,'confirmed'],['n2','ma','back',690,'booked'],['n3','ol','relax',660,'booked'],['n4','ol','classic',930,'confirmed'],['n2','iv','back',720,'booked'],['n1','iv','classic',990,'booked']].map(([clientId,staffId,serviceId,start,status],i)=>{const v=s.services.find(x=>x.id===serviceId);return {id:'a'+i,date:d,clientId,staffId,serviceId,start,status,duration:v.duration,serviceName:v.name,price:v.price}});
 s.staff[0].rate=120;s.staff[1].percent=40;s.staff[2].rate=80;s.staff[2].percent=25;s.staff[3].rate=70;s.staff[4].rate=60;
 const prev=monthShift(d.slice(0,7),-1);let n=0;
 for(const day of monthDays(prev)){
  if(!venue(s,day))continue;
  for(const m of s.staff.filter(bookable))for(let k=0;k<2;k++){
   const list=s.services.filter(x=>x.staffIds.includes(m.id)),v=list[(n*7+k)%list.length];
   const at=free(s,m.id,day,v.duration)[k*8];if(at===undefined)continue;
   s.bookings.push({id:'h'+n++,date:day,clientId:'n'+(n%4+1),staffId:m.id,serviceId:v.id,start:at,status:'done',duration:v.duration,serviceName:v.name,price:v.price});
  }
 }
 s.expenses=[['Оренда',18000,'Оренда приміщення'],['Матеріали',4200,'Олії та рушники'],['Комунальні',2600,'Світло й вода'],['Реклама',1500,'Соцмережі']].map(([category,amount,note],i)=>({id:'e'+i,date:prev+'-'+String(3+i*5).padStart(2,'0'),category,amount,note}));
 return s;
};
// Сертифікати: облік номіналу й списань. Гроші CRM не приймає, код легко диктувати (без 0/O, 1/I/L, 5/S, 8/B).
const certAlphabet='ACDEFGHJKMNPRTUWXY234679';
const certCode=(rand=Math.random)=>Array.from({length:7},(_,i)=>i===3?'-':certAlphabet[Math.floor(rand()*certAlphabet.length)]).join('');
const certNorm=t=>String(t||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const certLeft=c=>c.kind==='money'?money(c.amount-(c.uses||[]).reduce((n,u)=>n+u.amount,0)):c.closed?0:1;
const certStatus=(c,d=dateKey())=>c.cancelled?'cancelled':c.closed||c.kind==='money'&&certLeft(c)<=0?'used':c.expires<d?'expired':'active';
const certStatuses={active:'Активний',used:'Використаний',expired:'Прострочений',cancelled:'Скасований'};
// Використаний (хоч частково) сертифікат не видаляють і не скасовують.
const certUsed=c=>Boolean(c.closed||c.uses?.length);
const certByCode=(s,code)=>(s.certificates||[]).find(c=>certNorm(c.code)===certNorm(code));
const certMonthsOf=s=>s.certMonths||12;
const addMonths=(d,n)=>{const m=monthShift(d.slice(0,7),n),last=monthDays(m).at(-1),x=m+d.slice(7);return x>last?last:x};
// Списання за запис: знімає попереднє списання цього запису й, якщо є код, списує наново.
const certApply=(s,a,code)=>{
 for(const c of s.certificates||[]){
  if(!c.uses?.some(u=>u.booking===a.id))continue;
  c.uses=c.uses.filter(u=>u.booking!==a.id);
  if(c.kind==='service'){delete c.closed;delete c.uses}
 }
 const asked=a.certSum;delete a.certSum;
 if(a.pay!=='cert'||a.status!=='done'||!code)return '';
 const c=certByCode(s,code),total=due(a);
 if(!c)return 'Сертифіката з таким кодом немає в базі.';
 const st=certStatus(c,a.date);
 if(st!=='active')return 'Сертифікат '+certStatuses[st].toLowerCase()+'.';
 if(!total)return 'Сума запису 0: списувати нічого.';
 const sum=c.kind==='money'?asked??Math.min(certLeft(c),total):total;
 if(!(sum>0))return 'Сума списання має бути більша за нуль.';
 if(sum>total)return 'Списати можна не більше суми запису.';
 if(c.kind==='money'&&sum>certLeft(c))return 'На сертифікаті залишилось менше.';
 (c.uses??=[]).push({date:a.date,amount:money(sum),booking:a.id});
 if(c.kind==='service')c.closed=true;
 a.certSum=money(sum);return '';
};
// Списання в сертифікатах і суми в записах мають збігатися.
const certMatch=s=>{
 if(!s.certificates)return true;
 const used=new Map();
 for(const c of s.certificates)for(const u of c.uses||[])if(u.booking)used.set(u.booking,money((used.get(u.booking)||0)+u.amount));
 for(const a of s.bookings)if(a.certSum!==undefined){if(used.get(a.id)!==a.certSum||a.status!=='done')return false;used.delete(a.id)}
 return !used.size;
};
const certLabels={salon:'Назва салону',title:'Заголовок',name:'Отримувач',value:'Номінал',code:'Код',date:'Строк дії',note:'Нотатка'};
const certDesignOK=d=>d===undefined||Boolean(d)&&[0,1,2].includes(d.bg)&&Boolean(d.pos)&&typeof d.pos==='object'&&Object.entries(d.pos).every(([k,v])=>Object.hasOwn(certLabels,k)&&Array.isArray(v)&&v.length===2&&v.every(n=>Number.isFinite(n)&&n>=0&&n<=1));
const usesOK=(l,isObj)=>l.length<=500&&l.every(u=>isObj(u)&&dateOK(u.date)&&Number.isFinite(u.amount)&&u.amount>0&&(u.booking===undefined||typeof u.booking==='string'&&u.booking.length<=100));
const certOK=(l,isObj,str)=>l===undefined||Array.isArray(l)&&l.length<=20000&&new Set(l.map(x=>certNorm(x?.code))).size===l.length&&l.every(x=>isObj(x)&&str(x.id,100)&&typeof x.code==='string'&&/^[A-Z0-9]{3,4}-[A-Z0-9]{3,4}$/.test(x.code)&&(x.kind==='money'?Number.isFinite(x.amount)&&x.amount>0&&x.amount<=1e7&&Array.isArray(x.uses)&&usesOK(x.uses,isObj)&&certLeft(x)>=0&&x.service===undefined:x.kind==='service'&&str(x.service,120)&&x.amount===undefined&&(x.uses===undefined||Array.isArray(x.uses)&&usesOK(x.uses,isObj)))&&(x.paid===undefined||isObj(x.paid)&&dateOK(x.paid.date)&&Number.isFinite(x.paid.sum)&&x.paid.sum>0&&x.paid.sum<=1e7)&&(x.cancelled===undefined||isObj(x.cancelled)&&dateOK(x.cancelled.date)&&typeof x.cancelled.refund==='boolean')&&dateOK(x.issued)&&dateOK(x.expires)&&x.expires>=x.issued&&(x.closed===undefined||x.closed===true)&&[x.name,x.note].every(v=>v===undefined||typeof v==='string'&&v.length<=200));
const historyOK=(l,key,ok)=>l===undefined||Array.isArray(l)&&l.length<=1000&&l.every((h,i)=>h&&dateOK(h.to)&&(!i||l[i-1].to<h.to)&&Array.isArray(h[key])&&h[key].length===7&&h[key].every(ok));
const valid=s=>{
 const isObj=x=>x&&typeof x==='object'&&!Array.isArray(x);
 const str=(v,n=120)=>typeof v==='string'&&v.trim().length>0&&v.length<=n;
 if(!isObj(s)||s.version!==1||typeof s.demo!=='boolean'||!Array.isArray(s.hours)||s.hours.length!==7||!s.hours.every(rangeOK)||!historyOK(s.hoursHistory,'hours',rangeOK))return false;
 for(const k of ['staff','clients','services','bookings']){const l=s[k];if(!Array.isArray(l)||l.length>20000||!l.every(x=>isObj(x)&&str(x.id,100))||new Set(l.map(x=>x.id)).size!==l.length)return false}
 const has=(l,id)=>l.some(x=>x.id===id);
 if(s.shift!==undefined&&!(isObj(s.shift)&&Array.isArray(s.shift.days)&&s.shift.days.length===7&&s.shift.days.every(x=>typeof x==='boolean')&&shiftOK(row(s.shift.from,s.shift.to,s.shift.pause))))return false;
 if(!s.staff.every(x=>(x.role===undefined||Object.hasOwn(roles,x.role))&&str(x.name)&&/^#[\da-f]{6}$/i.test(x.color)&&Array.isArray(x.week)&&x.week.length===7&&x.week.every(shiftOK)&&historyOK(x.weekHistory,'week',shiftOK)&&isObj(x.overrides)&&Object.entries(x.overrides).every(([d,v])=>dateOK(d)&&shiftOK(v))&&(x.rate===undefined||Number.isFinite(x.rate)&&x.rate>=0&&x.rate<=1000000)&&(x.percent===undefined||Number.isFinite(x.percent)&&x.percent>=0&&x.percent<=100)&&[x.phone,x.telegram].every(v=>v===undefined||typeof v==='string'&&v.length<=40)&&(x.tgChat===undefined||typeof x.tgChat==='string'&&/^-?\d{5,20}$/.test(x.tgChat))&&(x.priority===undefined||Number.isInteger(x.priority)&&x.priority>=1&&x.priority<=99)&&(x.hidden===undefined||x.hidden===true)&&(x.left===undefined||dateOK(x.left))&&(x.payHistory===undefined||Array.isArray(x.payHistory)&&x.payHistory.length<=1000&&x.payHistory.every((h,i,l)=>isObj(h)&&dateOK(h.to)&&(!i||l[i-1].to<h.to)&&Number.isFinite(h.rate)&&h.rate>=0&&h.rate<=1000000&&Number.isFinite(h.percent)&&h.percent>=0&&h.percent<=100))))return false;
 if(!s.staff.every(x=>x.reasons===undefined||isObj(x.reasons)&&Object.entries(x.reasons).every(([d,v])=>Object.hasOwn(x.overrides,d)&&Object.hasOwn(absences,v))))return false;
 const logins=s.staff.filter(x=>x.login!==undefined);
 if(!logins.every(x=>typeof x.login==='string'&&/^[a-z0-9][a-z0-9_.-]{2,31}$/.test(x.login))||new Set(logins.map(x=>x.login)).size!==logins.length)return false;
 if(s.expenses!==undefined&&!(Array.isArray(s.expenses)&&s.expenses.length<=20000&&new Set(s.expenses.map(x=>x?.id)).size===s.expenses.length&&s.expenses.every(x=>isObj(x)&&str(x.id,100)&&dateOK(x.date)&&str(x.category,60)&&Number.isFinite(x.amount)&&x.amount>0&&x.amount<=1e9&&(x.note===undefined||typeof x.note==='string'&&x.note.length<=200)&&(x.repeat===undefined||typeof x.repeat==='boolean')&&x.category.trim().toLowerCase()!=='зарплата')))return false;
 // Позначка «Віддано»: лише облік, ніяких виплат у системі немає.
 if(s.payouts!==undefined&&!(Array.isArray(s.payouts)&&s.payouts.length<=20000&&s.payouts.every((x,i,l)=>isObj(x)&&has(s.staff,x.staffId)&&/^\d{4}-(0[1-9]|1[0-2])$/.test(x.month)&&l.findIndex(y=>y.staffId===x.staffId&&y.month===x.month)===i)))return false;
 if(!s.clients.every(x=>typeof x.name==='string'&&x.name.length<=120&&typeof x.phone==='string'&&x.phone.length<=40&&(x.name.trim()||phone(x.phone))&&(!phone(x.phone)||phone(x.phone).length>=7&&phone(x.phone).length<=15))||new Set(s.clients.map(x=>phone(x.phone)).filter(Boolean)).size!==s.clients.filter(x=>phone(x.phone)).length)return false;
 // Теги й власні поля клієнта: перелік задає власник, картка посилається на нього за id.
 const defs=(l,max)=>l===undefined||Array.isArray(l)&&l.length<=max&&l.every(x=>isObj(x)&&str(x.id,100)&&str(x.name,40))&&new Set(l.map(x=>x.id)).size===l.length&&new Set(l.map(x=>x.name.trim().toLowerCase())).size===l.length;
 if(!defs(s.clientTags,30)||!defs(s.clientFields,10))return false;
 const tagIds=new Set((s.clientTags||[]).map(x=>x.id)),fieldIds=new Set((s.clientFields||[]).map(x=>x.id));
 if(!s.clients.every(x=>(x.archived===undefined||x.archived===true)&&(x.consent===undefined||dateOK(x.consent))&&(x.note===undefined||typeof x.note==='string'&&x.note.length<=clientNoteMax)&&(x.tags===undefined||Array.isArray(x.tags)&&new Set(x.tags).size===x.tags.length&&x.tags.every(t=>tagIds.has(t)))&&(x.fields===undefined||isObj(x.fields)&&Object.entries(x.fields).every(([k,v])=>fieldIds.has(k)&&str(v,500)))))return false;
 // Власні поля співробітника й послуги: так само, як у клієнта.
 for(const [list,key] of [['staff','staffFields'],['services','serviceFields']]){if(!defs(s[key],10))return false;const ids=new Set((s[key]||[]).map(x=>x.id));if(!s[list].every(x=>x.fields===undefined||isObj(x.fields)&&Object.entries(x.fields).every(([k,v])=>ids.has(k)&&str(v,500))))return false}
 if(!s.services.every(x=>x.image===undefined||imageOK(x.image)))return false;
 // Розсилки: збережений список клієнтів і текст; відправки немає, доки не підключено канал.
 if(s.mailings!==undefined&&!(Array.isArray(s.mailings)&&s.mailings.length<=1000&&new Set(s.mailings.map(x=>x?.id)).size===s.mailings.length&&s.mailings.every(x=>isObj(x)&&str(x.id,100)&&str(x.name,100)&&dateOK(x.date)&&typeof x.text==='string'&&x.text.length<=mailMax&&Array.isArray(x.clientIds)&&x.clientIds.length<=20000&&new Set(x.clientIds).size===x.clientIds.length&&x.clientIds.every(i=>has(s.clients,i)))))return false;
 if(![...s.clients,...s.staff].every(x=>x.birthday===undefined||birthdayOK(x.birthday)))return false;
 // Справи: дзвінок клієнту, довільна справа або позначка про закрите привітання.
 if(s.tasks!==undefined&&!(Array.isArray(s.tasks)&&s.tasks.length<=20000&&new Set(s.tasks.map(x=>x?.id)).size===s.tasks.length&&s.tasks.every(x=>isObj(x)&&str(x.id,150)&&dateOK(x.date)&&(x.done===undefined||dateOK(x.done))&&(x.kind==='call'?has(s.clients,x.clientId)&&['time','ask'].includes(x.reason)&&(x.note===undefined||typeof x.note==='string'&&x.note.length<=200):x.kind==='todo'?str(x.text,200)&&(x.staffId===undefined||has(s.staff,x.staffId))&&(x.due===undefined||dateOK(x.due)):x.kind==='request'?str(x.name,60)&&str(x.phone,40)&&[x.serviceId,x.staffId].every(v=>v===undefined||str(v,100))&&(x.want===undefined||dateOK(x.want))&&(x.part===undefined||Object.hasOwn(dayParts,x.part))&&(x.comment===undefined||str(x.comment,200))&&(x.at===undefined||str(x.at,30)):x.kind==='bday'&&x.done!==undefined))))return false;
 const o=s.online;
 if(o!==undefined&&!(isObj(o)&&typeof o.on==='boolean'&&Number.isInteger(o.days)&&o.days>=1&&o.days<=90&&Number.isInteger(o.lead)&&o.lead>=0&&o.lead<=72&&typeof o.prices==='boolean'&&[[o.phone,40],[o.address,160]].every(([v,n])=>typeof v==='string'&&v.length<=n)))return false;
 if(!s.services.every(x=>x.noOnline===undefined||x.noOnline===true)||!s.bookings.every(x=>(x.online===undefined||x.online===true)&&(x.onlineName===undefined||str(x.onlineName,60))))return false;
 if(s.noShowLimit!==undefined&&!(Number.isInteger(s.noShowLimit)&&s.noShowLimit>=1&&s.noShowLimit<=100))return false;
 if(s.certMonths!==undefined&&!(Number.isInteger(s.certMonths)&&s.certMonths>=1&&s.certMonths<=120))return false;
 if(s.recurring!==undefined&&typeof s.recurring!=='boolean'||!s.bookings.every(x=>x?.series===undefined||str(x.series,100)))return false;
 if(!certOK(s.certificates,isObj,str)||!certDesignOK(s.certDesign)||s.salonName!==undefined&&!(typeof s.salonName==='string'&&s.salonName.length<=80))return false;
 if(s.cardFields!==undefined&&!(Array.isArray(s.cardFields)&&new Set(s.cardFields).size===s.cardFields.length&&s.cardFields.every(k=>Object.hasOwn(cardKeys,k))))return false;
 const count=v=>Number.isInteger(v)&&v>=0&&v<=1e6;
 if(s.supplyTracking!==undefined&&typeof s.supplyTracking!=='boolean'||s.supplyThreshold!==undefined&&!(Number.isInteger(s.supplyThreshold)&&s.supplyThreshold>=1&&s.supplyThreshold<=100))return false;
 if(s.supplies!==undefined&&!(Array.isArray(s.supplies)&&s.supplies.length<=1000&&s.supplies.every(x=>isObj(x)&&str(x.id,100)&&str(x.name,80)&&(x.note===undefined||typeof x.note==='string'&&x.note.length<=200)&&(x.buy===undefined||x.buy===true)&&(x.uses===undefined||count(x.uses)&&x.uses>0&&x.uses<=100000)&&(x.since===undefined||dateOK(x.since))&&(x.base===undefined||count(x.base))&&(x.snooze===undefined||count(x.snooze)))&&new Set(s.supplies.map(x=>x.id)).size===s.supplies.length))return false;
 // Посилання на видалений витратник нешкідливе: лічильник його не бачить.
 if(!s.services.every(x=>x.supplyId===undefined||str(x.supplyId,100)))return false;
 if(!s.services.every(x=>str(x.name)&&Number.isInteger(x.duration)&&x.duration>=5&&x.duration<=720&&Number.isFinite(x.price)&&x.price>=0&&Array.isArray(x.staffIds)&&x.staffIds.every(y=>has(s.staff,y))))return false;
 return s.bookings.every(x=>s.staff.some(m=>m.id===x.staffId&&bookable(m))&&has(s.clients,x.clientId)&&has(s.services,x.serviceId)&&dateOK(x.date)&&Number.isInteger(x.start)&&x.start>=0&&Number.isInteger(x.duration)&&x.duration>=5&&x.duration<=720&&x.start+x.duration<=1440&&Object.hasOwn(statuses,x.status)&&str(x.serviceName)&&Number.isFinite(x.price)&&x.price>=0&&discountOK(x)&&(x.certSum===undefined||x.pay==='cert'&&Number.isFinite(x.certSum)&&x.certSum>0&&x.certSum<=x.price)&&(x.note===undefined||typeof x.note==='string'&&x.note.length<=200));
};
// Що показувати на картці запису в календарі: ім'я клієнта й майстра є завжди.
const cardKeys={phone:'Телефон',service:'Послуга',price:'Ціна',status:'Статус',note:'Нотатка'};
const cardFieldsOf=s=>s.cardFields||['service','status'];
const mailMax=600, clientNoteMax=2000;
// Імпорт CSV: роздільник (кома, «;» чи таб) визначаємо за першим рядком.
const csvParse=text=>{
 const t=String(text).replace(/^\uFEFF/,''),first=t.split(/\r?\n/,1)[0].replace(/"[^"]*"/g,''),sep=[';','\t',','].sort((a,b)=>first.split(b).length-first.split(a).length)[0];
 const rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<t.length;i++){const c=t[i];
  if(quoted){if(c!=='"')cell+=c;else if(t[i+1]==='"'){cell+='"';i++}else quoted=false}
  else if(c==='"'&&!cell)quoted=true;
  else if(c===sep){row.push(cell);cell=''}
  else if(c==='\n'||c==='\r'){if(c==='\r'&&t[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell=''}
  else cell+=c;
 }
 if(cell||row.length){row.push(cell);rows.push(row)}
 return rows.filter(r=>r.some(x=>x.trim()));
};
// Поля імпорту: назва в інтерфейсі й те, як колонка може називатися у файлі (EasyWeek та інші).
const impFields={
 clients:{name:['Ім’я',/^(ім.?я|имя|first.?name|name|client|customer|клієнт|клиент|піб|фио)/i],surname:['Прізвище',/^(прізвище|фамилия|last.?name|surname)/i],phone:['Телефон',/(телефон|phone|моб)/i],birthday:['День народження',/(народж|рожден|birth)/i],note:['Примітка',/(примітка|нотат|коментар|комментар|заметк|note|comment)/i]},
 services:{name:['Назва',/^(назва|название|послуга|услуга|service|name|title)/i],price:['Ціна, грн',/(ціна|цена|вартість|стоимость|price)/i],duration:['Тривалість, хв',/(тривалість|длительность|duration)/i]}
};
const impGuess=(kind,head)=>{const used=new Set();return Object.fromEntries(Object.entries(impFields[kind]).map(([k,[,re]])=>{const i=head.findIndex((h,i)=>!used.has(i)&&re.test(h.trim()));used.add(i);return [k,i]}))};
const impPrice=t=>{let v=t.replace(/[^\d.,]/g,'').replace(/[.,]+$/,'');v=v.includes('.')?v.replace(/,/g,''):v.replace(',','.');return v&&!t.trim().startsWith('-')?Number(v):NaN};
const impMinutes=t=>{const v=t.trim().toLowerCase(),c=/^(\d{1,2}):([0-5]\d)(:00)?$/.exec(v);if(c)return c[1]*60+Number(c[2]);const h=/(\d+)\s*(год|час|h)/.exec(v),m=/(\d+)\s*(хв|мин|m)/.exec(v);return h||m?(h?h[1]*60:0)+(m?Number(m[1]):0):/^\d+$/.test(v)?Number(v):NaN};
// Лише додає: наявні записи не змінюються. Дубль клієнта — за телефоном (без номера за іменем), послуги — за назвою.
const impPlan=(s,kind,rows,map)=>{
 const add=[];let dup=0,bad=0;
 const low=x=>x.trim().toLowerCase(),key=kind==='clients'?c=>phone(c.phone)||'n:'+low(c.name):v=>low(v.name),seen=new Set(s[kind].map(key));
 for(const row of rows){
  const get=k=>String(row[map[k]]??'').trim();let x;
  if(kind==='clients'){
   const name=[get('name'),get('surname')].filter(Boolean).join(' '),raw=get('phone'),number=tel(/^[1-9]\d{8}$/.test(raw)?'0'+raw:raw),digits=phone(number),b=get('birthday'),iso=/^(\d{4}-\d\d-\d\d)/.exec(b),birthday=iso?iso[1]:birthdayParse(b),note=get('note');
   // Excel псує довгі номери (3.8E+11), а літери в номері означають, що колонку вибрано не ту.
   if(!name&&!digits||nameProblem(name)||name.length>120||raw&&(/\p{L}/u.test(raw)||digits.length<7||digits.length>15||number.length>40))bad++;
   else x={id:id(),name,phone:number,...(birthday&&birthdayOK(birthday)?{birthday}:{}),...(note?{note:note.slice(0,clientNoteMax)}:{})};
  }else{
   const name=get('name'),price=impPrice(get('price')),duration=impMinutes(get('duration'));
   if(!name||name.length>120||!(price>=0&&price<=1e7)||!(duration>=5&&duration<=720))bad++;
   else x={id:id(),name,duration,price:money(price),staffIds:[]};
  }
  if(x){if(seen.has(key(x)))dup++;else{seen.add(key(x));add.push(x)}}
 }
 return {add,dup,bad};
};
// Клієнт потрапляє в розсилку, якщо він не в архіві й має повний номер (10+ цифр).
const mailable=c=>!c.archived&&phone(c.phone).length>=10;
const fill=(text,name)=>text.replace(/\{ім['’]я\}/gi,String(name).trim().split(/\s+/)[0]);
// SMS: кирилиця — 70 символів (67 у частині), латиниця — 160 (153). Рахуємо за найдовшою підстановкою імені.
const smsInfo=(text,names)=>{const parts=t=>{if(!t)return 0;const u=/[^\x00-\x7f]/.test(t),one=u?70:160,many=u?67:153;return t.length<=one?1:Math.ceil(t.length/many)};return {chars:text.length,parts:Math.max(...(names.length?names:['']).map(n=>parts(fill(text,n))))}};
const plural=(n,[one,few,many])=>{const m=Math.abs(n)%100,d=m%10;return n+' '+(m>10&&m<20?many:d===1?one:d>1&&d<5?few:many)};
return {seriesMax,seriesDates,onlineOf,onlineMasters,onlineServices,onlineBounds,onlineSlots,onlineNearest,dayParts,csvParse,impFields,impGuess,impPlan,absences,absenceOf,span,pruneFields,imageMax,birthdayParse,birthdayShow,birthdays,clientNoteMax,tel,telShow,phoneHas,tidy,nameProblem,noShows,noShowLimitOf,mailMax,mailable,fill,smsInfo,cardKeys,cardFieldsOf,plural,DAYS,statuses,dateKey,parseDate,day,add,id,min,time,phone,dateOK,rangeOK,shiftOK,row,overlaps,active,occupies,staffShift,venue,segments,interval,why,nearestFree,slotProblem,moveProblem,loadFor,free,impacted,empty,sample,valid,roles,bookable,defaultShift,shiftOf,shiftMinutes,reason,suggest,conflicts,econ,money,payMethods,discountOf,due,permKeys,permNeeds,defaultRoles,validRoles,monthOf,monthShift,monthDays,categories,keepRates,keepSchedule,certCode,certNorm,certLeft,certStatus,certStatuses,cashOf,certSold,takings,certUsed,certByCode,certMonthsOf,addMonths,certApply,certMatch,certLabels,report,reportCSV,reportMaxDays,supplyVisits,supplyUsed,supplyThresholdOf,supplyLimit};
})();

if(typeof module!=='undefined')module.exports=Core;

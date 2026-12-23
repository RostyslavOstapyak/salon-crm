'use strict';
const Core0=require('../core.js');
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process'),net=require('node:net');
const C=require('../core.js'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'salon-server-test-'));
const out=[],delay=ms=>new Promise(r=>setTimeout(r,ms));let child;
const pass=s=>{out.push(s);console.log(out.length+'. '+s)};
async function port(){const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p}
(async()=>{const p=await port(),url='http://127.0.0.1:'+p;
 let onlineLimits='1000,100,200';
 function start(){child=spawn(process.execPath,[path.join(__dirname,'server.cjs')],{env:{...process.env,SALON_DATA_DIR:dir,SALON_HOST:'127.0.0.1',SALON_PORT:String(p),SALON_ORIGIN:url,SALON_TELEGRAM_API:'http://127.0.0.1:'+tgPort,SALON_DEV_CONTACT:'@salon_dev',SALON_ALERT_DELAY:'1500',SALON_ONLINE_LIMITS:onlineLimits,SALON_TLS_CERT:'',SALON_TLS_KEY:''},stdio:'ignore',windowsHide:true})}
 async function stop(){if(child.exitCode===null&&!child.signalCode){const done=new Promise(r=>child.once('exit',r));child.kill();await done}}
 const request=async(route,{method='GET',cookie='',data,origin=url}={})=>{const h={};if(cookie)h.cookie=cookie;if(method!=='GET'){h.origin=origin;h['Content-Type']='application/json'}
 return fetch(url+route,{method,headers:h,body:method==='GET'?undefined:JSON.stringify(data??{})})};
 async function ready(){for(let i=0;i<90;i++){try{if((await request('/api/session')).ok)return}catch{}await delay(80)}throw Error('No server')}
 async function check(route,code,opts){const r=await request(route,opts);const j=await r.json();assert.equal(r.status,code,JSON.stringify(j));return [j,r]}
 const post=(data,cookie)=>({method:'POST',data,cookie});
 const put=(cookie,rev,data)=>({method:'PUT',data:{rev,data},cookie});
 const data=async(cookie)=>(await check('/api/data',200,{cookie}))[0];
 const tgPort=await port(),tgLog=[];let tgStatus=200;
 const tgStub=require('node:http').createServer((q,r)=>{let t='';q.on('data',c=>t+=c);q.on('end',()=>{tgLog.push({url:q.url,body:JSON.parse(t||'{}')});r.writeHead(tgStatus);r.end('{}')})});
 await new Promise(r=>tgStub.listen(tgPort,'127.0.0.1',r));tgStub.unref();
 const getCookie=r=>r.headers.get('set-cookie').split(';')[0];
 const ownerPassword='owner-test-only-246810',assistantPassword='reception-test-only-246810';
 async function onlineBooking(){
  const json=x=>JSON.parse(JSON.stringify(x)),before=json((await data(owner)).data);
  const own=async change=>{const v=await data(owner),x=json(v.data);change(x);await check('/api/data',200,put(owner,v.rev,x))};
  const replace=next=>own(x=>{for(const k of Object.keys(x))delete x[k];Object.assign(x,next)});
  const key=()=>require('node:crypto').randomBytes(16).toString('hex');
  const send=(code,body,opts={})=>check('/api/book',code,{method:'POST',data:{key:key(),...body},...opts}).then(r=>r[0]);
  const seed=C.sample();seed.bookings=[];seed.tasks=[];seed.online={on:false,days:30,lead:2,prices:true,phone:'+380441234567',address:'вул. Тестова, 1'};
  await replace(seed);
  await check('/api/book',404);await check('/api/book/slots?service=a&staff=b&date=2026-01-01',404);await send(404,{name:'Ян',phone:'0671112233'});
  assert((await (await request('/book')).text()).includes('book.js'));
  await own(x=>{x.online.on=true});
  const [cat]=await check('/api/book',200);
  assert.deepEqual(Object.keys(cat).sort(),['first','last','prices','salon','services','staff']);
  assert.deepEqual(Object.keys(cat.salon).sort(),['address','name','phone']);
  for(const v of cat.services)assert(Object.keys(v).every(k=>['id','name','duration','price','image','staffIds'].includes(k)));
  for(const m of cat.staff)assert.deepEqual(Object.keys(m).sort(),['id','name']);
  assert(!JSON.stringify(cat).includes(C.phone(seed.clients[0].phone)));
  const srv=cat.services[0],master=srv.staffIds[0];
  let date=cat.first,times=[];
  for(let i=0;i<20&&times.length<4;i++){date=C.add(cat.first,i+1);times=(await check('/api/book/slots?service='+srv.id+'&staff='+master+'&date='+date,200))[0].times}
  assert.deepEqual(times,C.onlineSlots((await data(owner)).data,master,date,srv.duration).map(C.time));
  const pick=t=>({serviceId:srv.id,staffId:master,date,time:t});
  await send(403,{name:'Ян',phone:'0671112233'},{origin:'http://evil.example'});
  await send(413,{name:'Ян',phone:'0671112233',comment:'x'.repeat(20000)});
  assert.equal((await send(422,{name:'123',phone:'0671112233'})).field,'name');
  assert.equal((await send(422,{name:'Ян',phone:'12345'})).field,'phone');
  await send(422,{name:'Ян',phone:'0671112233',date:C.add(cat.last,1)});
  const rev=(await data(owner)).rev,stale=json((await data(owner)).data),k=key();
  const first=await send(200,{key:k,name:'Нова Клієнтка',phone:'067 111 22 33',comment:'біля вікна',price:1,status:'done',clientId:seed.clients[0].id,...pick(times[0])});
  assert.deepEqual(first,{ok:true,kind:'booking'});
  let v=await data(owner),a=v.data.bookings[0],service=v.data.services.find(x=>x.id===srv.id);
  assert(v.rev===rev+1&&a.price===service.price&&a.status==='booked'&&a.online&&a.clientId!==seed.clients[0].id&&a.note==='біля вікна');
  await check('/api/data',409,put(owner,rev,stale));
  await send(200,{key:k,name:'Нова Клієнтка',phone:'0671112233',...pick(times[0])});assert.equal((await data(owner)).data.bookings.length,1,'a repeat adds nothing');
  assert.equal((await send(409,{name:'Інша',phone:'0672223344',...pick(times[0])})).field,'time');
  const free=(await check('/api/book/slots?service='+srv.id+'&staff='+master+'&date='+date,200))[0].times;
  const race=await Promise.all(['0673330001','0673330002'].map(phone=>request('/api/book',{method:'POST',data:{key:key(),name:'Ян',phone,...pick(free[0])}})));
  assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
  // Наявний клієнт: та сама відповідь, картка не змінюється й не дублюється.
  const old=seed.clients[0],count=(await data(owner)).data.clients.length;
  const later=(await check('/api/book/slots?service='+srv.id+'&staff='+master+'&date='+date,200))[0].times;
  assert.deepEqual(await send(200,{name:'Інше Ім’я',phone:old.phone,...pick(later.at(-1))}),{ok:true,kind:'booking'});
  v=await data(owner);a=v.data.bookings.at(-1);assert(v.data.clients.length===count&&a.clientId===old.id&&a.onlineName==='Інше Ім’я'&&v.data.clients.find(c=>c.id===old.id).name===old.name);
  pass('Online booking: off by default, allowlisted catalog, server takes price and status, one slot goes to one client');
  {const base=json((await data(owner)).data),two=base.services.find(s=>s.id===srv.id).staffIds.slice(0,2);assert.equal(two.length,2);
   await own(x=>{x.services.find(s=>s.id===srv.id).staffIds=two;x.staff.find(m=>m.id===two[0]).priority=2;x.staff.find(m=>m.id===two[1]).priority=1});
   const now=(await data(owner)).data,union=(await check('/api/book/slots?service='+srv.id+'&date='+date,200))[0].times;
   assert.deepEqual(union,[...new Set(two.flatMap(m=>C.onlineSlots(now,m,date,srv.duration)))].sort((a,b)=>a-b).map(C.time));
   const both=union.find(t=>two.every(m=>C.onlineSlots(now,m,date,srv.duration).map(C.time).includes(t))),any={serviceId:srv.id,date,time:both},name=id=>now.staff.find(m=>m.id===id).name,k1=key();
   assert.deepEqual(await send(200,{key:k1,name:'Перший',phone:'0677770001',...any}),{ok:true,kind:'booking',master:name(two[1])},'priority decides');
   assert.equal((await send(200,{key:k1,name:'Перший',phone:'0677770001',...any})).master,name(two[1]));
   assert.equal((await send(200,{name:'Другий',phone:'0677770002',...any})).master,name(two[0]));
   assert.equal((await send(409,{name:'Третій',phone:'0677770003',...any})).field,'time');
   await replace(base)}
  pass('Online booking with any master: union of free times, assigned by priority, 409 when all are busy');

  assert.deepEqual(await send(200,{name:'<img src=x onerror=alert(1)>',phone:'0674440000',part:'evening',comment:'після роботи'}),{ok:true,kind:'request'});
  v=await data(owner);let ask=v.data.tasks[0];assert(ask.kind==='request'&&ask.part==='evening'&&ask.phone==='+380674440000'&&v.data.clients.length===count&&v.data.bookings.length===3);
  await send(200,{name:'Ян',phone:'0674440000'});let snap=(await data(owner)).rev;
  assert.match((await send(422,{name:'Ян',phone:'0674440000'})).error,/Зателефонуйте/);
  await send(200,{name:'Бот',phone:'0675550000',website:'http://spam'});assert.equal((await data(owner)).rev,snap,'limit and honeypot change nothing');
  await own(x=>{x.services.find(s=>s.id===srv.id).noOnline=true});
  await send(422,{name:'Ян',phone:'0676660000',...pick(times[1])});assert(!(await check('/api/book',200))[0].services.some(s=>s.id===srv.id));
  await own(x=>{delete x.services.find(s=>s.id===srv.id).noOnline});
  pass('Online requests: stored for «Справи», limited per phone, honeypot and hidden services refused');

  const [{roles}]=await check('/api/team',200,{cookie:owner});
  await check('/api/team',201,post({name:'onlineqa',password:'online-test-only-135790',role:'admin'},owner));
  const oq=getCookie((await check('/api/login',200,post({name:'onlineqa',password:'online-test-only-135790'})))[1]);
  const set=async on=>{const l=json(roles);l.find(r=>r.id==='admin').perms=Object.fromEntries(C.permKeys.map(k=>[k,on.includes(k)]));await check('/api/roles',200,{method:'PUT',cookie:owner,data:{roles:l}})};
  await set(['bookView','bookOwn']);v=await data(oq);assert(!('tasks' in v.data));
  let x=json(v.data);x.tasks=[];await check('/api/data',403,put(oq,v.rev,x));
  await set(['bookView','bookEdit']);v=await data(oq);assert(v.data.tasks.every(t=>t.phone==='—'));
  x=json(v.data);x.online={...x.online,on:false};await check('/api/data',403,put(oq,v.rev,x));
  x=json(v.data);x.tasks[0].done=C.dateKey();await check('/api/data',200,put(oq,v.rev,x));
  assert.equal((await data(owner)).data.tasks[0].phone,'+380674440000','a role without client access keeps the stored phone');
  await check('/api/roles',200,{method:'PUT',cookie:owner,data:{roles}});await check('/api/team/disable',200,post({name:'onlineqa'},owner));
  const [{audit}]=await check('/api/audit',200,{cookie:owner});
  const web=audit.filter(e=>e.by==='Онлайн');assert(web.length===7&&!JSON.stringify(web).includes('674440000')&&!web.some(e=>(e.items||[]).some(i=>i.important)));
  const files=fs.readdirSync(path.join(dir,'backups'));assert.equal(files.filter(f=>f.startsWith('online-')).length,1,'one online snapshot an hour');
  const Tg=require('./telegram.cjs'),told=Tg.events({...seed,tasks:[]},(await data(owner)).data).filter(e=>e.kind==='request');
  assert(told.length===1&&!/674440000/.test(told[0].text));
  pass('Online booking roles: tasks and phones follow rights, only the owner switches it, journal and snapshots are protected');

  onlineLimits='';await stop();start();await ready();
  for(let i=0;i<5;i++)await send(200,{name:'Ян',phone:'06788800'+i+'0'});
  await send(429,{name:'Ян',phone:'0678880099'});await check('/api/login',401,post({name:'owner',password:'wrong-password-000'}));
  onlineLimits='1000,100,200';await stop();start();await ready();
  await replace(before);
  pass('Online booking limits per address leave staff sign-in working');
 }
 start();await ready();
 await check('/api/data',401);assert.equal((await request('/server-data/state.json')).status,404);pass('No unauthenticated data or direct snapshot access');
 {const html=await (await request('/')).text(),scripts=[...html.matchAll(/data-src="([^"]+)"/g)].map(m=>m[1]);assert(scripts.length&&html.includes('src="server-ui.js"')&&!html.includes('script defer src="app/'));
 for(const s of [...scripts,'core.js','theme.js','styles.css','server-ui.js'])assert.equal((await request('/'+s)).status,200,s);assert.equal((await request('/server/server.cjs')).status,404);pass('Page and every interface file are served from the single source');}
 const code=fs.readFileSync(path.join(dir,'setup-code.txt'),'utf8').trim();
 await check('/api/setup',403,post({name:'owner',password:ownerPassword,code:'є'.repeat(36)}));
 const [,own]=await check('/api/setup',201,post({name:'owner',password:ownerPassword,code}));let owner=getCookie(own);
 assert.match(own.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);assert.equal(fs.existsSync(path.join(dir,'setup-code.txt')),false);
 await check('/api/setup',409,post({name:'owner2',password:ownerPassword,code}));pass('Setup code is one-time, owner login creates a protected session');
 await check('/api/team',201,post({name:'reception',password:assistantPassword},owner));
 const [,rec]=await check('/api/login',200,post({name:'reception',password:assistantPassword}));let desk=getCookie(rec);
 await check('/api/team',403,{cookie:desk});pass('Owner creates an individual desk account; desk cannot manage accounts');
 assert.equal((await check('/api/session',200,{cookie:owner}))[0].user.devContact,'@salon_dev');assert(!('devContact' in (await check('/api/session',200,{cookie:desk}))[0].user));pass('The developer contact for mailing requests reaches the owner only');
 const s=C.sample();assert.equal((await data(owner)).rev,0);
 await check('/api/data',200,put(owner,0,s));assert.equal((await data(desk)).data.clients[0].name,'Анна К.');
 pass('Two independent sessions see the same clients and schedules');
 await check('/api/data',403,{...put(owner,1,s),origin:'http://other-site.invalid'});pass('Writes from another origin are refused');
 const t=C.dateKey(), d=C.add(t,7-C.day(t));
 const old=await data(desk);
 const findStart=C.free(s,'ma',d,60)[0];
 assert(Number.isInteger(findStart));
 function withVisit(base,id,clientId){const z=JSON.parse(JSON.stringify(base));z.bookings.push({id,clientId,staffId:'ma',serviceId:'classic',date:d,start:findStart,status:'booked',duration:60,price:950,serviceName:'Класичний масаж'});return z}
 const responses=await Promise.all([request('/api/data',put(owner,old.rev,withVisit(s,'parallel-a','n1'))),request('/api/data',put(desk,old.rev,withVisit(old.data,'parallel-b','n2')))]);
 assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
 const now=await data(owner);const z=(await data(desk)).data;z.bookings.push({...now.data.bookings.at(-1),id:'illegal-overlap',clientId:'n3'});
 await check('/api/data',422,put(desk,now.rev,z));pass('Concurrent edits produce one success; retry cannot double-book that slot');
 const h=JSON.parse(JSON.stringify(now.data));h.hours[0]=null;await check('/api/data',403,put(desk,now.rev,h));await check('/api/data',200,put(owner,now.rev,h));const closed=await data(owner);assert(Core0.conflicts(closed.data).some(x=>x.booking.id.startsWith('parallel-')),'schedule change must surface conflicts, not be refused');const back=JSON.parse(JSON.stringify(closed.data));back.hours=now.data.hours;await check('/api/data',200,put(owner,closed.rev,back));pass('Schedule changes are owner-only; they are saved and reported as conflicts instead of being refused');
 {const fresh=await data(owner),e=JSON.parse(JSON.stringify(fresh.data));e.expenses=[{id:'x1',date:'2026-11-03',category:'Оренда',amount:1000,note:''}];
  await check('/api/data',403,put(desk,fresh.rev,e));await check('/api/data',200,put(owner,fresh.rev,e));
  const cur=await data(owner),bad=JSON.parse(JSON.stringify(cur.data));bad.expenses[0].amount=-5;await check('/api/data',422,put(owner,cur.rev,bad));
  const rate=JSON.parse(JSON.stringify(cur.data));rate.staff[0].rate=150;await check('/api/data',403,put(desk,cur.rev,rate));
  const pay=JSON.parse(JSON.stringify((await data(owner)).data));pay.payouts=[{staffId:pay.staff[0].id,month:'2026-11'}];const rev=(await data(owner)).rev;await check('/api/data',403,put(desk,rev,pay));await check('/api/data',200,put(owner,rev,pay));assert(!JSON.stringify((await data(desk)).data).includes('payouts'));
  const ml=JSON.parse(JSON.stringify((await data(owner)).data));ml.mailings=[{id:'mail1',name:'Тест',date:'2026-12-01',text:'Знижка',clientIds:[ml.clients[0].id]}];const mrev=(await data(owner)).rev;await check('/api/data',403,put(desk,mrev,ml));await check('/api/data',200,put(owner,mrev,ml));assert(!JSON.stringify((await data(desk)).data).includes('mailings'),'mailings must not reach a role without the right');ml.mailings[0].clientIds=['none'];await check('/api/data',422,put(owner,(await data(owner)).rev,ml));
  pass('Mailings need their own right: 403 without it, hidden from the desk, validated');
  pass('Expenses and pay rates are owner-only and validated on server');}
 {const Core=require('../core.js'),s=Core.empty();s.staff=[{id:'p',name:'P',color:'#112233',rate:100,percent:20,week:Array.from({length:7},()=>Core.row(600,1080,Core.row(780,840))),overrides:{}}];
  s.services=[{id:'a',name:'A',duration:60,price:1000,staffIds:['p']}];s.clients=[{id:'c',name:'C',phone:'0501234567'}];
  s.bookings=[['2026-11-02','done'],['2026-11-03','done'],['2026-11-03','cancelled'],['2026-11-04','booked']].map(([date,status],i)=>({id:'b'+i,date,clientId:'c',staffId:'p',serviceId:'a',start:600+i*60,status,duration:60,serviceName:'A',price:1000}));
  s.expenses=[{id:'e',date:'2026-11-10',category:'Оренда',amount:500,note:''}];assert(Core.valid(s));
  const e=Core.econ(s,'2026-11','2026-12-01'),p=e.staff[0];
  assert.equal(p.minutes,25*7*60);assert.equal(p.base,25*7*100);assert.equal(p.revenue,2000);assert.equal(p.share,400);assert.equal(p.pay,p.base+400);assert.equal(e.pending,1);assert.equal(e.profit,2000-p.pay-500);
  assert.equal(Core.econ(s,'2026-11','2026-11-05').staff[0].minutes,4*7*60);
  pass('Pay = hours x rate + percent of completed services; cancelled and unfinished bookings excluded');
  const v=s.staff[0],raised=Core.keepRates(v,{...v,rate:200,percent:50},'2026-11-03'),t={...s,staff:[raised]};assert(Core.valid(t));
  assert.deepEqual(raised.payHistory,[{to:'2026-11-02',rate:100,percent:20}]);
  const q=Core.econ(t,'2026-11','2026-11-03').staff[0];assert.equal(q.base,7*100+7*200);assert.equal(q.share,200+500);assert(q.rateMixed&&q.percentMixed);
  assert.equal(Core.econ(t,'2026-10','2026-12-01').staff[0].base,Core.econ(s,'2026-10','2026-12-01').staff[0].base);
  assert.deepEqual(Core.keepRates(raised,{...raised,rate:300},'2026-11-03').payHistory,raised.payHistory);
  assert.equal(Core.keepRates({...v,rate:0,percent:0},v,'2026-11-03').payHistory,undefined);
  assert(!Core.valid({...t,staff:[{...raised,payHistory:[{to:'2026-11-02',rate:-1,percent:0}]}]}));
  pass('A new rate applies from the day of the change; earlier days and bookings keep the old one');
  const off=Array(7).fill(null),m=Core.keepSchedule(v,{...v,week:off},'week','2026-11-03'),u=Core.keepSchedule(s,{...s,hours:off},'hours','2026-11-03');
  for(const next of [{...s,staff:[m]},u]){assert(Core.valid(next));assert.equal(Core.econ(next,'2026-11','2026-11-05').staff[0].minutes,7*60);assert.equal(Core.econ(next,'2026-10','2026-12-01').staff[0].pay,Core.econ(s,'2026-10','2026-12-01').staff[0].pay)}
  assert.deepEqual(Core.keepSchedule(m,{...m,week:v.week},'week','2026-11-03').weekHistory,m.weekHistory);
  assert(!Core.valid({...s,hoursHistory:[{to:'2026-11-02',hours:[]}]}));assert(!Core.valid({...s,staff:[{...m,weekHistory:[{to:'x',week:off}]}]}));
  pass('A new schedule or salon hours apply from the day of the change; earlier pay stays');}
 {const cur=await data(owner),copy=v=>JSON.parse(JSON.stringify(v)),t=copy(cur.data);
  t.clientTags=[{id:'vip',name:'VIP'}];t.clientFields=[{id:'al',name:'Алергії'}];
  await check('/api/data',403,put(desk,cur.rev,t));await check('/api/data',200,put(owner,cur.rev,t));
  for(const bad of [d=>d.clients[0].tags=['nope'],d=>d.clients[0].fields={nope:'x'},d=>d.clientTags.push({id:'v2',name:'vip'}),d=>d.clientFields[0].name='']){const v=await data(owner),x=copy(v.data);bad(x);await check('/api/data',422,put(owner,v.rev,x))}
  let v=await data(desk);const x=copy(v.data);x.clients[0].tags=['vip'];x.clients[0].fields={al:'горіхи'};await check('/api/data',200,put(desk,v.rev,x));
  v=await data(desk);{const z=copy(v.data);z.clients[0].archived=true;await check('/api/data',403,put(desk,v.rev,z));z.clients.shift();await check('/api/data',403,put(desk,v.rev,z))}
  {const o=await data(owner),z=copy(o.data);z.clients[0].archived=true;await check('/api/data',200,put(owner,o.rev,z));const d=await data(desk),y2=copy(d.data);delete y2.clients[0].archived;await check('/api/data',403,put(desk,d.rev,y2));const o2=await data(owner),z2=copy(o2.data);delete z2.clients[0].archived;await check('/api/data',200,put(owner,o2.rev,z2))}
  v=await data(desk);const y=copy(v.data);y.clientTags=[];y.clients[0].tags=[];await check('/api/data',403,put(desk,v.rev,y));
  await check('/api/team/role',200,post({name:'reception',role:'cleaner'},owner));
  const hidden=(await data(desk)).data;assert(!hidden.clientTags&&!hidden.clientFields&&hidden.clients.every(c=>!c.tags&&!c.fields));
  await check('/api/team/role',200,post({name:'reception',role:'admin'},owner));
  assert.deepEqual((await data(owner)).data.clients[0].tags,['vip']);
  pass('Only the owner defines client tags and fields; values need client rights and stay hidden without them');}
 {const copy=v=>JSON.parse(JSON.stringify(v)),[{roles}]=await check('/api/team',200,{cookie:owner});
  assert(roles.find(r=>r.id==='admin').perms.tagView&&!roles.find(r=>r.id==='master').perms.tagView,'master does not see tags by default');
  const off=copy(roles);off.find(r=>r.id==='admin').perms.tagView=false;await check('/api/roles',200,{method:'PUT',cookie:owner,data:{roles:off}});
  let v=await data(desk);assert(v.data.clients.length&&!v.data.clientTags&&v.data.clientFields&&v.data.clients.every(c=>!('tags' in c)),'no tags in the answer');
  const forged=copy(v.data);forged.clients[0].tags=['vip'];await check('/api/data',403,put(desk,v.rev,forged));
  const own=copy(v.data);own.clients[1].tags=[];await check('/api/data',403,put(desk,v.rev,own));
  const edit=copy(v.data);edit.clients[0].note='без тегів';await check('/api/data',200,put(desk,v.rev,edit));
  assert.deepEqual((await data(owner)).data.clients[0].tags,['vip'],'stored tags survive an edit without the tag right');
  await check('/api/roles',200,{method:'PUT',cookie:owner,data:{roles}});assert.deepEqual((await data(desk)).data.clients[0].tags,['vip']);
  pass('Client tags need their own right: absent from the answer, 403 on change, kept on other edits');}
 {const copy=v=>JSON.parse(JSON.stringify(v)),add=async(who,code,id)=>{const v=await data(who),x=copy(v.data);x.clients.push({id,name:'Імпортований '+id,phone:''});await check('/api/data',code,{method:'PUT',data:{rev:v.rev,data:x,import:true},cookie:who})};
  await add(desk,403,'imp-a');await add(owner,200,'imp-b');
  const v=await data(owner),x=copy(v.data);x.clients=x.clients.filter(c=>c.id!=='imp-b');await check('/api/data',200,put(owner,v.rev,x));
  const w=await data(owner),bad=copy(w.data);bad.clients[0].consent='так';await check('/api/data',422,put(owner,w.rev,bad));
  pass('CSV import is the owner’s only; a bad consent date is rejected');}
 {const copy=v=>JSON.parse(JSON.stringify(v));
  const attempt=async(who,code,change,extra={})=>{const v=await data(who),x=copy(v.data);change(x);return check('/api/data',code,{method:'PUT',data:{rev:v.rev,data:x,...extra},cookie:who})};
  await attempt(desk,400,d=>d.clients.push({id:'bad',name:'123',phone:''}));
  await attempt(owner,400,d=>d.clients[0].name='?!');
  await attempt(desk,403,d=>d.noShowLimit=5);
  await attempt(owner,422,d=>d.noShowLimit=0);
  await attempt(owner,200,d=>d.noShowLimit=3);
  await attempt(owner,422,d=>d.clients[0].note='x'.repeat(2001));
  await attempt(desk,200,d=>d.clients[0].note='Алергія на олію');
  await attempt(desk,200,d=>d.clients.push({id:'nm',name:'Ян 2',phone:'+380501230000'}));
  await attempt(desk,400,d=>d.clients.push({id:'old',name:'555',phone:''}),{restore:true});
  await attempt(owner,200,d=>d.clients.push({id:'old',name:'555',phone:''}),{restore:true});
  await attempt(owner,200,d=>d.clients.find(c=>c.id==='old').note='Старе ім’я не блокує');
  await check('/api/team/role',200,post({name:'reception',role:'cleaner'},owner));
  assert(!/Алергія|Старе ім/.test(JSON.stringify((await data(desk)).data)));
  await check('/api/team/role',200,post({name:'reception',role:'admin'},owner));
  await attempt(owner,200,d=>{d.clients=d.clients.filter(c=>!['nm','old'].includes(c.id));delete d.noShowLimit});
  pass('Client name, note and no-show limit are checked by the server');}
 {const copy=v=>JSON.parse(JSON.stringify(v)),put1=async(who,code,change)=>{const v=await data(who),x=copy(v.data);change(x);return check('/api/data',code,put(who,v.rev,x))};
  await put1(desk,200,d=>{d.clients.push({id:'bd',name:'Іменинник',phone:'',birthday:'05-20'});d.tasks=[{id:'t1',date:'2026-12-01',kind:'call',clientId:'bd',reason:'ask'}]});
  await put1(owner,422,d=>d.clients.at(-1).birthday='31-31');await put1(owner,422,d=>d.tasks[0].clientId='none');
  await put1(owner,200,d=>d.staff[0].birthday='1990-05-20');
  await check('/api/team/role',200,post({name:'reception',role:'cleaner'},owner));
  const seen=(await data(desk)).data;assert(!seen.tasks&&!/birthday|Іменинник/.test(JSON.stringify(seen)),'tasks and birthdays stay on the server');
  await put1(desk,403,d=>d.tasks=[{id:'t2',date:'2026-12-01',kind:'todo',text:'x'}]);
  await check('/api/team/role',200,post({name:'reception',role:'admin'},owner));
  await put1(owner,200,d=>{delete d.tasks;delete d.staff[0].birthday;d.clients=d.clients.filter(c=>c.id!=='bd')});
  pass('Tasks and birthdays need their rights and are validated');}
 {const cur=await data(owner),t=JSON.parse(JSON.stringify(cur.data));t.cardFields=['phone','note'];
  await check('/api/data',403,put(desk,cur.rev,t));await check('/api/data',200,put(owner,cur.rev,t));
  for(const bad of [['nope'],['phone','phone'],'phone']){const v=await data(owner),x=JSON.parse(JSON.stringify(v.data));x.cardFields=bad;await check('/api/data',422,put(owner,v.rev,x))}
  assert.deepEqual((await data(desk)).data.cardFields,['phone','note']);
  pass('Only the owner chooses what the booking card shows; the choice is validated and reaches every role');}
 const b=fs.readdirSync(path.join(dir,'backups'));assert(b.length>=4);
 assert(b.map(n=>JSON.parse(fs.readFileSync(path.join(dir,'backups',n),'utf8'))).some(v=>v.data.demo&&v.rev===1));
 assert(!fs.readFileSync(path.join(dir,'state.json'),'utf8').includes(ownerPassword));pass('Backups preserve prior valid state; database does not contain raw passwords');
 {const cur=await data(owner),next=()=>JSON.parse(JSON.stringify(cur.data));
  await check('/api/team',403,post({name:'intruder',password:assistantPassword},desk));await check('/api/team/disable',403,post({name:'reception'},desk));
  const seen=(await data(desk)).data;
  for(const edit of [d=>d.staff.push({...d.staff[0],id:'new-person'}),d=>d.staff[0].name='X',d=>d.services[0].price=1,d=>d.hours[1]=null,d=>d.demo=!d.demo,d=>d.shift={days:[true,true,true,true,true,false,false],from:600,to:900,pause:null},d=>d.expenses=[],d=>d.clients.pop(),d=>d.bookings.pop()]){const d=JSON.parse(JSON.stringify(seen));edit(d);await check('/api/data',403,put(desk,cur.rev,d))}
  assert.equal((await data(owner)).rev,cur.rev);pass('Desk account gets 403 on every owner-only action');
  const linked=next();linked.staff.push({...linked.staff[0],id:'adm',role:'admin',login:'reception'});await check('/api/data',403,put(desk,cur.rev,linked));
  const twice=JSON.parse(JSON.stringify(linked));twice.staff.push({...twice.staff.at(-1),id:'adm2'});await check('/api/data',422,put(owner,cur.rev,twice));
  const wrong=next();wrong.staff[0].login='Not valid';await check('/api/data',422,put(owner,cur.rev,wrong));
  await check('/api/data',200,put(owner,cur.rev,linked));assert.equal((await data(owner)).data.staff.at(-1).login,'reception');pass('Only the owner links an account, and to one card only');}
 {const cur=await data(owner),n=JSON.parse(JSON.stringify(cur.data));n.clients.push({id:'jr',name:'Журнал Тест',phone:'0509998877'});
  await check('/api/data',200,put(owner,cur.rev,n));
  await check('/api/audit',401);await check('/api/audit',403,{cookie:desk});
  const [{audit}]=await check('/api/audit',200,{cookie:owner});
  assert.deepEqual(audit[0].items,[{type:'clients',text:'Додано клієнта: Журнал Тест'}]);assert.equal(audit[0].by,'owner');
  assert(audit.some(a=>a.items?.some(i=>i.type==='accounts'))&&audit.some(a=>a.items?.some(i=>i.type==='expenses')));
  const text=JSON.stringify(audit);assert(!text.includes('0509998877')&&!text.includes(ownerPassword)&&!text.includes(assistantPassword));
  pass('Action journal records changes without phones or passwords, owner only');}
 {const hidden=d=>({pay:d.staff.map(m=>[m.id,m.rate,m.percent]),expenses:d.expenses});
  const before=(await data(owner)).data,view=await data(desk);
  assert(before.expenses.length&&before.staff.some(m=>m.rate)&&before.staff.some(m=>m.percent));
  assert(!/"(rate|percent|expenses)"/.test(JSON.stringify(view))&&C.valid(view.data));
  for(const edit of [d=>d.staff[0].percent=99,d=>d.expenses=before.expenses,d=>d.staff.pop()]){const d=JSON.parse(JSON.stringify(view.data));edit(d);await check('/api/data',403,put(desk,view.rev,d))}
  view.data.clients.push({id:'keep',name:'Збереження Тест',phone:'0507776655'});await check('/api/data',200,put(desk,view.rev,view.data));
  const after=(await data(owner)).data;assert.deepEqual(hidden(after),hidden(before));assert(after.clients.some(c=>c.id==='keep'));
  const [{audit}]=await check('/api/audit',200,{cookie:owner});assert.deepEqual(audit[0].items,[{type:'clients',text:'Додано клієнта: Збереження Тест'}]);
  pass('Desk account never receives pay or expenses, and saving keeps them intact');}
 {const pw='master-test-only-246810';
  await check('/api/team',201,post({name:'maria',password:pw,role:'master'},owner));
  const [,m]=await check('/api/login',200,post({name:'maria',password:pw}));const mc=getCookie(m);
  let cur=await data(owner);const linked=JSON.parse(JSON.stringify(cur.data));linked.staff.find(x=>x.id==='ma').login='maria';await check('/api/data',200,put(owner,cur.rev,linked));
  cur=await data(owner);const own=await data(mc);
  assert(C.valid(own.data)&&own.data.staff.length===1&&own.data.bookings.length&&own.data.bookings.every(a=>a.staffId==='ma'));
  assert(!/"(rate|percent|expenses)"|000 000 00/.test(JSON.stringify(own.data)));
  {const row={id:'c1',code:'K7M-4PX',kind:'money',amount:1000,uses:[{date:'2026-12-01',amount:300}],issued:'2026-12-01',expires:'2027-12-01'};
   const mv=await data(mc),mx=JSON.parse(JSON.stringify(mv.data));mx.certificates=[row];await check('/api/data',403,put(mc,mv.rev,mx));
   const dv=await data(desk),dx=JSON.parse(JSON.stringify(dv.data));dx.certificates=[row];await check('/api/data',200,put(desk,dv.rev,dx));
   assert(!JSON.stringify((await data(mc)).data).includes('K7M-4PX')&&JSON.stringify((await data(owner)).data).includes('K7M-4PX'));
   {const [{roles}]=await check('/api/team',200,{cookie:owner}),p=id=>roles.find(r=>r.id===id).perms;assert(p('admin').certView&&p('admin').certEdit&&!p('master').certView)}
   const c1=JSON.parse(JSON.stringify((await data(owner)).data));c1.certificates[0].uses[0].amount=2000;await check('/api/data',422,put(owner,(await data(owner)).rev,c1));
   const c2=JSON.parse(JSON.stringify((await data(owner)).data));c2.certificates.push({...c2.certificates[0],id:'c2',code:'k7m4px'});await check('/api/data',422,put(owner,(await data(owner)).rev,c2));
   const c3=JSON.parse(JSON.stringify((await data(owner)).data));delete c3.certificates;await check('/api/data',403,put(mc,(await data(owner)).rev,c3));
   const c4=JSON.parse(JSON.stringify((await data(owner)).data));c4.certificates=[];await check('/api/data',200,put(owner,(await data(owner)).rev,c4));
  {const get=async who=>await data(who),copy=x=>JSON.parse(JSON.stringify(x));
   let v=await get(desk);const base=copy((await get(owner)).data),withCert=copy(v.data);
   const a=withCert.bookings.find(x=>x.status!=='done');Object.assign(a,{status:'done',pay:'cert',certSum:Math.min(a.price,500)});delete a.discount;
   withCert.certificates=[...(withCert.certificates||[]),{id:'c5',code:'ACD-EFG',kind:'money',amount:1000,name:'Таємна',paid:{date:a.date,sum:1000},uses:[{date:a.date,amount:a.certSum,booking:a.id}],issued:'2026-12-01',expires:'2027-12-01'}];
   const broken=copy(withCert);broken.certificates.at(-1).uses=[];await check('/api/data',422,put(desk,v.rev,broken));
   await check('/api/data',200,put(desk,v.rev,withCert));
   v=await get(desk);const gone=copy(v.data);gone.certificates=[];await check('/api/data',403,put(desk,v.rev,gone));
   const voided=copy(v.data);voided.certificates.at(-1).cancelled={date:'2026-12-02',refund:true};await check('/api/data',403,put(desk,v.rev,voided));
   const term=copy(v.data);term.certMonths=6;await check('/api/data',403,put(desk,v.rev,term));
   v=await get(owner);const back=copy(v.data);back.bookings=base.bookings;back.certificates=base.certificates;await check('/api/data',200,put(owner,v.rev,back));}
   pass('Certificates: need their own right (403 for master, hidden), code unique, usage cannot exceed face value');}
  {const month=d.slice(0,7),want=C.econ(cur.data,month).staff.find(x=>x.id==='ma');assert(want.rate);
   for(const q of ['','&id=ol','&card=ol&staffId=ol']){const [r]=await check('/api/pay?month='+month+q,200,{cookie:mc});assert.deepEqual(r,{pay:want})}
   assert(!/payHistory/.test(JSON.stringify(own.data)));
   const text=JSON.stringify(want);for(const x of cur.data.staff)if(x.id!=='ma')assert((x.name===want.name||!text.includes(x.name))&&!text.includes('"'+x.id+'"'));
   await check('/api/pay?month='+month,401);await check('/api/pay?month=2026-13',422,{cookie:mc});assert.equal((await check('/api/pay?month='+month,200,{cookie:desk}))[0].pay.id,'adm');await check('/api/pay?month='+month,404,{cookie:owner});
   pass('An employee gets their own pay and nobody else’s')}
  const [{roles}]=await check('/api/team',200,{cookie:owner});await check('/api/team',403,{cookie:mc});await check('/api/roles',403,{method:'PUT',cookie:mc,data:{roles}});
  const set=async(...on)=>{const l=JSON.parse(JSON.stringify(roles));l[1].perms=Object.fromEntries(C.permKeys.map(k=>[k,on.includes(k)]));await check('/api/roles',200,{method:'PUT',cookie:owner,data:{roles:l}})};
  // Each permission: refused without it, accepted with it.
  const free=C.free(cur.data,'ma',d,60).at(-1);
  const cases=[
   [['bookView','bookOwn'],'bookEdit',x=>x.bookings[0].start=free,{date:d}],
   [['bookView','bookOwn'],'bookCancel',x=>x.bookings.find(a=>a.status!=='cancelled').status='cancelled'],
   [['bookView','clientView'],'clientEdit',x=>x.clients.push({id:'pc',name:'Права Тест',phone:'0501112233'})],
   [['teamView'],'teamEdit',x=>x.staff[0].name+=' (зміна)'],
   [['serviceView'],'serviceEdit',x=>x.services[0].price+=1],
   [[],'economy',x=>x.expenses=[...(x.expenses||[]),{id:'pe',date:d,category:'Інше',amount:5,note:''}]]];
  for(const [base,perm,change] of cases){
   for(const [on,code] of [[base,403],[[...base,perm],200]]){
    await set(...on);const v=await data(mc),x=JSON.parse(JSON.stringify(v.data));
    if(perm==='bookEdit'){const a=x.bookings.find(a=>a.status==='booked'||a.status==='confirmed');Object.assign(a,{date:d,start:free})}else change(x);
    await check('/api/data',code,put(mc,v.rev,x));
   }
  }
  {await set('bookView','bookOwn');const v=await data(mc),x=JSON.parse(JSON.stringify(v.data)),a=x.bookings.find(a=>a.status==='booked'||a.status==='confirmed');
   const bad=JSON.parse(JSON.stringify(x));bad.bookings.find(y=>y.id===a.id).status='confirmed';bad.bookings.find(y=>y.id===a.id).start+=15;await check('/api/data',403,put(mc,v.rev,bad));
   a.status='done';await check('/api/data',200,put(mc,v.rev,x));pass('Master with own-only right marks own booking done without edit right');}
  {await set('bookView','bookOwn','bookEdit');const v=await data(mc),open=a=>a.status==='booked'||a.status==='confirmed';
   for(const forge of [a=>a.price=100000,a=>a.duration+=15,a=>a.serviceName='X']){const x=JSON.parse(JSON.stringify(v.data));forge(x.bookings.find(open));await check('/api/data',403,put(mc,v.rev,x))}
   // The browser keeps a client that has just left its view; the next save must still pass.
   await set('bookView','bookEdit');const w=await data(mc),x=JSON.parse(JSON.stringify(w.data));
   const moved=x.bookings[0],was=moved.clientId,to=x.clients.find(c=>c.id!==was).id;for(const a of x.bookings)if(a.clientId===was)a.clientId=to;await check('/api/data',200,put(mc,w.rev,x));
   const after=await data(mc);assert(!after.data.clients.some(c=>c.id===was));x.bookings.find(a=>a.id===moved.id).status='done';await check('/api/data',200,put(mc,after.rev,x));}
  await set('serviceView','serviceEdit');assert((await data(mc)).data.staff.length>1);
  const end=await data(owner);assert(end.data.staff.length===cur.data.staff.length&&end.data.bookings.length===cur.data.bookings.length&&end.data.clients.length===cur.data.clients.length+1);
  assert.deepEqual(end.data.staff.map(x=>[x.rate,x.percent]),cur.data.staff.map(x=>[x.rate,x.percent]));
  pass('Every permission is refused when off and allowed when on; hidden data survives');
  {const day=C.add(d,-14),o=await data(owner),z=JSON.parse(JSON.stringify(o.data)),at=C.free(z,'ma',day,60);
   for(const [i,id] of ['past-desk','past-role'].entries())z.bookings.push({id,clientId:z.clients[0].id,staffId:'ma',serviceId:'classic',date:day,start:at[i*4],status:'booked',duration:60,price:950,serviceName:'Класичний масаж'});
   await check('/api/data',200,put(owner,o.rev,z));
   const done=async(cookie,id,code)=>{const v=await data(cookie),x=JSON.parse(JSON.stringify(v.data));x.bookings.find(a=>a.id===id).status='done';await check('/api/data',code,put(cookie,v.rev,x))};
   await set('bookView');await done(mc,'past-role',403);await done(desk,'past-desk',200);await set('bookView','bookEdit');await done(mc,'past-role',200);
   const l=await data(owner),y=JSON.parse(JSON.stringify(l.data));y.bookings=y.bookings.filter(a=>!a.id.startsWith('past-'));await check('/api/data',200,put(owner,l.rev,y));
   pass('A forgotten past visit is closed by the administrator; refused without the edit right')}
  {await set('teamView','teamEdit','economy');const v=await data(mc),x=JSON.parse(JSON.stringify(v.data)),m=x.staff.find(a=>a.id==='ma'),was={rate:m.rate||0,percent:m.percent||0};
   m.rate=was.rate+10;m.payHistory=[{to:'2000-01-01',rate:1,percent:1}];await check('/api/data',200,put(mc,v.rev,x));
   const saved=(await data(owner)).data.staff.find(a=>a.id==='ma');assert.deepEqual(saved.payHistory,[{to:C.add(C.dateKey(),-1),...was}]);
   await set('teamView','teamEdit');const w=await data(mc),y=JSON.parse(JSON.stringify(w.data));assert(!/"(rate|percent|payHistory)"/.test(JSON.stringify(w.data)));
   y.staff.find(a=>a.id==='ma').name+=' !';await check('/api/data',200,put(mc,w.rev,y));
   assert.deepEqual((await data(owner)).data.staff.find(a=>a.id==='ma').payHistory,saved.payHistory);
   pass('Pay history is written by the server, hidden without economy access and survives saving');
   const q=await data(mc),z=JSON.parse(JSON.stringify(q.data)),a=z.staff.find(a=>a.id==='ma'),week=a.week;
   a.week=week.map(()=>null);a.weekHistory=[{to:'2000-01-01',week}];await check('/api/data',200,put(mc,q.rev,z));
   assert.deepEqual((await data(owner)).data.staff.find(a=>a.id==='ma').weekHistory,[{to:C.add(C.dateKey(),-1),week}]);
   const r=await data(mc),f=JSON.parse(JSON.stringify(r.data));f.hoursHistory=[{to:'2000-01-01',hours:f.hours}];await check('/api/data',403,put(mc,r.rev,f));
   const o=await data(owner),b=JSON.parse(JSON.stringify(o.data));b.staff.find(a=>a.id==='ma').week=week;await check('/api/data',200,put(owner,o.rev,b));
   pass('Schedule history is written by the server for staff and cannot be forged');}
  const extra=[...roles,{id:'temp',name:'Тимчасова',perms:{...roles[0].perms}}];
  await check('/api/roles',200,{method:'PUT',cookie:owner,data:{roles:extra}});await check('/api/team/role',403,post({name:'maria',role:'temp'},mc));await check('/api/team/role',200,post({name:'maria',role:'temp'},owner));
  const [refused]=await check('/api/roles',409,{method:'PUT',cookie:owner,data:{roles}});assert.deepEqual(refused.users,['maria']);
  const broken=JSON.parse(JSON.stringify(roles));broken[0].perms.bookView=false;await check('/api/roles',422,{method:'PUT',cookie:owner,data:{roles:broken}});
  await check('/api/team/role',200,post({name:'maria',role:'master'},owner));await check('/api/roles',200,{method:'PUT',cookie:owner,data:{roles}});
  pass('Owner creates, assigns and deletes roles; an assigned role cannot be deleted');
  const last=await data(owner),un=JSON.parse(JSON.stringify(last.data));delete un.staff.find(x=>x.id==='ma').login;await check('/api/data',200,put(owner,last.rev,un));}
 {const pw='cleaner-test-only-135790',acc={name:'halyna',password:pw,role:'cleaner'};
  const hire=(cur,login='halyna')=>{const n=JSON.parse(JSON.stringify(cur.data));n.staff.push({id:'hired',name:'Нова Людина',role:'cleaner',color:'#112233',phone:'0671112233',telegram:'@nova',login,week:n.staff[0].week,overrides:{}});return n};
  const send=(cookie,cur,next,account)=>({method:'PUT',cookie,data:{rev:cur.rev,data:next,account}});
  let cur=await data(owner);
  await check('/api/data',403,send(desk,cur,cur.data,acc));
  await check('/api/data',422,send(owner,cur,cur.data,acc));
  await check('/api/data',422,send(owner,cur,hire(cur),{...acc,password:'short'}));
  await check('/api/data',409,send(owner,cur,hire(cur,'maria'),{...acc,name:'maria'}));
  assert.equal((await data(owner)).rev,cur.rev);
  await check('/api/data',200,send(owner,cur,hire(cur),acc));
  const [,h]=await check('/api/login',200,post({name:'halyna',password:pw}));const hc=getCookie(h),mine=await data(hc);
  assert(mine.data.staff.length===1&&mine.data.staff[0].phone==='0671112233'&&!mine.data.bookings.length&&!mine.data.clients.length);
  assert((await data(desk)).data.staff.filter(m=>m.login!=='reception').every(m=>!m.phone&&!m.telegram));
  pass('Employee and account are created together; a cleaner sees only their own card');
  cur=await data(owner);const [{roles}]=await check('/api/team',200,{cookie:owner});
  const all=JSON.parse(JSON.stringify(roles));Object.assign(all[1].perms,{teamView:true,teamEdit:true});await check('/api/roles',200,{method:'PUT',cookie:owner,data:{roles:all}});
  await check('/api/team/role',200,post({name:'halyna',role:'master'},owner));
  for(const edit of [d=>d.staff.at(-1).left=C.dateKey(),d=>d.staff.push({...d.staff[0],id:'no-account'})]){const v=await data(hc),x=JSON.parse(JSON.stringify(v.data));edit(x);await check('/api/data',403,put(hc,v.rev,x))}
  {const v=await data(hc),x=JSON.parse(JSON.stringify(v.data));x.staff.at(-1).priority=2;await check('/api/data',403,put(hc,v.rev,x));
   const o=await data(owner),y=JSON.parse(JSON.stringify(o.data));y.staff.find(m=>m.id==='hired').priority=2;await check('/api/data',200,put(owner,o.rev,y));y.staff.find(m=>m.id==='hired').priority=0;await check('/api/data',422,put(owner,(await data(owner)).rev,y));
   pass('Master priority is set by the owner only and must be 1–99');
   const w=await data(hc),z=JSON.parse(JSON.stringify(w.data));z.staff.at(-1).hidden=true;await check('/api/data',403,put(hc,w.rev,z));
   const o2=await data(owner),y2=JSON.parse(JSON.stringify(o2.data));y2.staff.find(m=>m.id==='hired').hidden=true;await check('/api/data',200,put(owner,o2.rev,y2));y2.staff.find(m=>m.id==='hired').hidden=false;await check('/api/data',422,put(owner,(await data(owner)).rev,y2));
   pass('Calendar visibility is set by the owner only');}
  await check('/api/roles',200,{method:'PUT',cookie:owner,data:{roles}});
  // TEAM-01, CL-05, SVC-01: причини відсутності, власні поля карток і картинка послуги.
  {const copy=v=>JSON.parse(JSON.stringify(v)),put1=async(who,code,change)=>{const v=await data(who),x=copy(v.data);change(x);return check('/api/data',code,put(who,v.rev,x))};
   const away=d=>{d.staff[0].overrides['2030-05-01']=null;d.staff[0].reasons={'2030-05-01':'sick'}};
   await put1(hc,403,away);await put1(owner,200,away);await put1(owner,422,d=>d.staff[0].reasons['2030-05-01']='holiday');
   await put1(hc,403,d=>d.staffFields=[{id:'sf',name:'Розмір форми'}]);
   await put1(desk,200,d=>{d.staffFields=[{id:'sf',name:'Розмір форми'}];d.serviceFields=[{id:'vf',name:'Матеріал'}]});
   await put1(desk,403,d=>d.staff[0].fields={sf:'M'});
   await put1(owner,200,d=>{d.staff[0].fields={sf:'M'};d.services[0].fields={vf:'олія'}});
   assert((await data(hc)).data.staff.every(m=>m.id===(mine.data.staff[0].id)||!m.fields));
   await put1(owner,422,d=>d.staff[0].fields={nope:'x'});
   await put1(desk,200,d=>{d.staffFields=[];d.serviceFields=[];for(const x of [...d.staff,...d.services])delete x.fields});
   const clean=(await data(owner)).data;assert([...clean.staff,...clean.services].every(x=>!x.fields));
   const pic='data:image/jpeg;base64,AAAA';
   await put1(desk,403,d=>d.services[0].image=pic);await put1(owner,200,d=>d.services[0].image=pic);
   for(const bad of ['data:image/svg+xml;base64,AAAA','data:image/jpeg;base64,'+'A'.repeat(40000),'http://x/a.jpg'])await put1(owner,422,d=>d.services[0].image=bad);
   assert((await request('/')).headers.get('content-security-policy').includes("img-src 'self' data:"));
   const [{roles:list}]=await check('/api/team',200,{cookie:owner}),off=copy(list);off.find(r=>r.id==='admin').perms.fieldEdit=false;
   await check('/api/roles',200,{method:'PUT',cookie:owner,data:{roles:off}});await put1(desk,403,d=>d.staffFields=[{id:'sf',name:'Інше'}]);
   await check('/api/roles',200,{method:'PUT',cookie:owner,data:{roles:list}});
   await put1(owner,200,d=>{delete d.services[0].image;delete d.staff[0].reasons;delete d.staff[0].overrides['2030-05-01']});
   pass('Absence reasons, card fields and service pictures: 403 without the right, removed field values are erased, bad values are refused');}
  cur=await data(owner);const bye=JSON.parse(JSON.stringify(cur.data));bye.staff.find(m=>m.id==='hired').left=C.dateKey();
  await check('/api/data',200,put(owner,cur.rev,bye));
  await check('/api/data',401,{cookie:hc});await check('/api/login',401,post({name:'halyna',password:pw}));
  assert((await data(owner)).data.staff.some(m=>m.id==='hired'&&m.left));
  assert.equal(C.staffShift(bye,'hired',C.add(C.dateKey(),7)),null);
  pass('Dismissal closes the account and keeps the card; only the owner adds or dismisses');}
 {const T=require('./telegram.cjs'),token='123456789:AAtest_token_for_stub_only_0123456789';
  const sent=[],real=globalThis.fetch;let code=200;
  globalThis.fetch=async(u,o)=>{sent.push({u,body:JSON.parse(o.body)});return {ok:code===200,status:code}};
  try{
   const prev=C.sample(),next=JSON.parse(JSON.stringify(prev)),m=next.staff[0];m.tgChat='555000111';
   const day=C.add(C.dateKey(),30),st=C.free(next,m.id,day,60)[0],svc=next.services.find(x=>x.staffIds.includes(m.id));
   next.bookings.push({id:'tg1',clientId:next.clients[0].id,staffId:m.id,serviceId:svc.id,date:day,start:st,status:'booked',duration:60,price:svc.price,serviceName:svc.name});
   const cfg={enabled:true,token,chat:'-1001234567890',events:{create:true,move:true,cancel:true,schedule:true,request:true}};
   await T.notify(cfg,prev,next);
   assert.equal(sent.length,2);assert.equal(sent[0].u,'https://api.telegram.org/bot'+token+'/sendMessage');
   assert.deepEqual(sent.map(x=>x.body.chat_id).sort(),['-1001234567890','555000111'].sort());
   assert(sent[0].body.text.includes('Новий запис')&&sent[0].body.text.includes(next.clients[0].name)&&sent[0].body.text.includes(m.name));
   assert(!sent.some(x=>x.body.text.includes(next.clients[0].phone)||/\d{7}/.test(x.body.text)));
   sent.length=0;const moved=JSON.parse(JSON.stringify(next));moved.bookings.find(a=>a.id==='tg1').start=st+60;await T.notify({...cfg,events:{...cfg.events,move:false}},next,moved);assert.equal(sent.length,0);
   await T.notify(cfg,next,moved);assert(sent.length&&sent[0].body.text.includes('перенесено'));
   sent.length=0;const gone=JSON.parse(JSON.stringify(moved));gone.bookings.find(a=>a.id==='tg1').status='cancelled';await T.notify(cfg,moved,gone);assert(sent[0].body.text.includes('скасовано'));
   sent.length=0;const sch=JSON.parse(JSON.stringify(gone));sch.staff[0].overrides['2030-01-01']=null;await T.notify(cfg,gone,sch);assert(sent[0].body.text.includes('графік'));
   sent.length=0;await T.notify({...cfg,enabled:false},prev,next);assert.equal(sent.length,0);
   code=500;await T.notify(cfg,prev,next);globalThis.fetch=async()=>{throw Error('offline')};await T.notify(cfg,prev,next);
  }finally{globalThis.fetch=real}
  pass('Telegram: requests and texts are right, no client phones, errors never throw');
  await check('/api/telegram',403,{cookie:desk});await check('/api/telegram',403,{...post({},desk),method:'PUT'});await check('/api/telegram',401);
  await check('/api/telegram',422,{method:'PUT',cookie:owner,data:{enabled:true,token:'bad',chat:'1',events:{}}});
  const [saved]=await check('/api/telegram',200,{method:'PUT',cookie:owner,data:{enabled:true,token,chat:'-1001234567890',events:{create:true,move:true,cancel:true,schedule:true,request:true}}});
  assert.deepEqual(saved,{enabled:true,hasToken:true,chat:'-1001234567890',events:{create:true,move:true,cancel:true,schedule:true,request:true}});
  for(const c of [owner,desk]){for(const route of ['/api/data','/api/session','/api/team','/api/audit']){const r=await request(route,{cookie:c});assert(!(await r.text()).includes(token),route)}}
  assert(!JSON.stringify((await check('/api/telegram',200,{cookie:owner}))[0]).includes(token));
  await check('/api/telegram',200,{method:'PUT',cookie:owner,data:{enabled:true,chat:'-1001234567890',events:{create:true,move:false,cancel:true,schedule:false}}});
  await check('/api/telegram/test',403,post({},desk));await check('/api/telegram/test',200,post({},owner));
  assert.equal(tgLog.at(-1).url,'/bot'+token+'/sendMessage');assert.equal(tgLog.at(-1).body.chat_id,'-1001234567890');
  let cur2=await data(owner);const day=C.add(C.dateKey(),21),m2=cur2.data.staff.find(x=>x.id==='ma'),st=C.free(cur2.data,'ma',day,60)[0];
  const nb=JSON.parse(JSON.stringify(cur2.data));nb.bookings.push({id:'tg-e2e',clientId:'n1',staffId:'ma',serviceId:'classic',date:day,start:st,status:'booked',duration:60,price:950,serviceName:'Класичний масаж'});
  tgLog.length=0;tgStatus=500;await check('/api/data',200,put(owner,cur2.rev,nb));
  for(let i=0;i<50&&!tgLog.length;i++)await delay(40);
  assert(tgLog.length&&tgLog[0].body.text.includes('Новий запис')&&!/\d{7}/.test(tgLog[0].body.text));assert((await data(owner)).data.bookings.some(a=>a.id==='tg-e2e'));
  tgStatus=200;await check('/api/telegram',200,{method:'PUT',cookie:owner,data:{enabled:true,clearToken:true,chat:'',events:{}}});assert.equal((await check('/api/telegram',200,{cookie:owner}))[0].hasToken,false);
  fs.readFileSync(path.join(dir,'state.json'),'utf8');
  pass('Telegram: owner-only settings, token never in API responses, Telegram failure does not break saving');}
 const newPassword='reception-changed-135790',change=(current,password)=>post({current,password},desk);
 const [,second]=await check('/api/login',200,post({name:'reception',password:assistantPassword}));
 await check('/api/password',401,post({current:assistantPassword,password:newPassword}));
 await check('/api/password',403,change('wrong-password-here',newPassword));await check('/api/password',422,change(assistantPassword,'short'));await check('/api/password',422,change(assistantPassword,assistantPassword));
 const oldDesk=desk,[,changed]=await check('/api/password',200,change(assistantPassword,newPassword));desk=getCookie(changed);
 await check('/api/data',200,{cookie:desk});await check('/api/data',401,{cookie:oldDesk});await check('/api/data',401,{cookie:getCookie(second)});await check('/api/data',200,{cookie:owner});
 await check('/api/login',401,post({name:'reception',password:assistantPassword}));await check('/api/login',200,post({name:'reception',password:newPassword}));
 pass('Password change needs the current password and signs out other devices of that account only');
 await check('/api/team/disable',200,post({name:'reception'},owner));await check('/api/data',401,{cookie:desk});pass('Disabling an account immediately revokes its active session');
 await stop();start();await ready();await check('/api/data',200,{cookie:owner});await check('/api/data',401,{cookie:desk});
 assert((await data(owner)).data.bookings.some(a=>a.id.startsWith('parallel-')));pass('Restart preserves records and sessions; revoked sessions stay revoked');
 {const sessionFile=path.join(dir,'sessions.json'),sha=c=>require('node:crypto').createHash('sha256').update(c.split('=')[1]).digest('hex');
  const login=async(name,password,remember)=>{const [,x]=await check('/api/login',200,post({name,password,remember}));return [getCookie(x),x.headers.get('set-cookie')]};
  const [long,header]=await login('owner',ownerPassword,true),[short,shortHeader]=await login('owner',ownerPassword);
  assert.match(header,/HttpOnly; SameSite=Strict; Max-Age=2592000/);assert.match(shortHeader,/Max-Age=28800/);
  let raw=fs.readFileSync(sessionFile,'utf8');assert(!raw.includes(long.split('=')[1])&&raw.includes(sha(long)),'only token hashes on disk');
  await stop();const disk=JSON.parse(raw);disk[sha(long)].until=Date.now()+3600000;disk[sha(short)].until=Date.now()-1;fs.writeFileSync(sessionFile,JSON.stringify(disk));start();await ready();
  await check('/api/data',401,{cookie:short});const [,again]=await check('/api/session',200,{cookie:long});assert.match(again.headers.get('set-cookie'),/Max-Age=2592000/);
  assert(JSON.parse(fs.readFileSync(sessionFile,'utf8'))[sha(long)].until>Date.now()+29*86400000);
  pass('Remember me: 30 days, hashed on disk, survives restart and is extended by use; expired sessions stay dead');
  const first='assist-test-only-111111',second='assist-test-only-222222';
  await check('/api/team',201,post({name:'olena',password:first},long));
  const [a]=await login('olena',first,true),[b2]=await login('olena',first);
  await check('/api/team/password',403,post({name:'olena',password:second},a));await check('/api/team/logout',403,post({name:'olena'},a));await check('/api/team/password',401,post({name:'olena',password:second}));
  await check('/api/team/password',422,post({name:'olena',password:'short'},long));await check('/api/team/password',404,post({name:'owner',password:second},long));
  await check('/api/team/password',200,post({name:'olena',password:second},long));
  for(const c of [a,b2])await check('/api/data',401,{cookie:c});await check('/api/login',401,post({name:'olena',password:first}));
  const [c1]=await login('olena',second,true),[c2]=await login('olena',second);
  await check('/api/logout-all',200,post({},c1));for(const c of [c1,c2])await check('/api/data',401,{cookie:c});await check('/api/data',200,{cookie:long});
  const [c3]=await login('olena',second,true);await check('/api/team/logout',200,post({name:'olena'},long));await check('/api/data',401,{cookie:c3});
  const [c4]=await login('olena',second,true);await stop();start();await ready();await check('/api/data',200,{cookie:c4});
  await check('/api/team/disable',200,post({name:'olena'},long));await stop();start();await ready();await check('/api/data',401,{cookie:c4});
  pass('Only the owner resets a password; reset, sign-out everywhere and disabling close every session, also after restart');
  const wrong=name=>post({name,password:'wrong-password-000'}),messages=[];
  for(const name of ['owner','nobody-here']){for(let i=0;i<5;i++)messages.push((await check('/api/login',401,wrong(name)))[0].error);messages.push((await check('/api/login',429,wrong(name)))[0].error)}
  assert.equal(new Set(messages.slice(0,6).concat(messages.slice(6))).size,2);assert.deepEqual(messages.slice(0,6),messages.slice(6));
  await check('/api/login',429,post({name:'owner',password:ownerPassword}));
  await stop();start();await ready();
  const burst=await Promise.all(Array.from({length:12},()=>request('/api/login',wrong('owner'))));assert.equal(burst.filter(x=>x.status===429).length,7);
  await stop();start();await ready();owner=long;
  pass('Five misses pause a login for 10 minutes, parallel ones included; the answer does not reveal whether the login exists');}
 {const M=require('./monitor.cjs'),c=M.defaults(),s={size:100,samples:M.MIN_SAMPLES,avgMs:c.limitMs+1,clients:1,bookings:2},now=Date.now();
  assert.deepEqual(M.due(c,s,now),['slow']);assert.deepEqual(M.due(c,{...s,samples:1},now),[]);
  assert.deepEqual(M.due({...c,alerts:{slow:now-3600000}},s,now),[]);assert.deepEqual(M.due({...c,alerts:{slow:now-86400000}},s,now),['slow']);
  assert.deepEqual(M.due(c,{...s,avgMs:1,size:c.limitMB*1048576+1},now),['size']);assert(M.text('slow',c,s).includes('мс'));
  await check('/api/team',201,post({name:'monika',password:'monitor-test-only-333333'},owner));const [,mx]=await check('/api/login',200,post({name:'monika',password:'monitor-test-only-333333'}));
  await check('/api/monitor',401);await check('/api/monitor',403,{cookie:getCookie(mx)});await check('/api/monitor',403,{...post({},getCookie(mx)),method:'PUT'});
  const set=(body,code=200)=>check('/api/monitor',code,{method:'PUT',cookie:owner,data:body});
  await set({chat:'nope',limitMB:1,limitMs:100},422);await set({chat:'',limitMB:0,limitMs:100},422);
  const [start0]=await check('/api/monitor',200,{cookie:owner});assert(start0.limitMB===30&&start0.actions===true&&start0.size>0&&start0.clients>0&&start0.bookings>0&&!start0.over.size);
  await check('/api/telegram',200,{method:'PUT',cookie:owner,data:{enabled:false,token:'123456789:AAtest_token_for_stub_only_0123456789',chat:'',events:{}}});
  tgLog.length=0;const [hot]=await set({chat:'777000111',limitMB:0.01,limitMs:60000});assert(hot.over.size);
  for(let i=0;i<50&&!tgLog.length;i++)await delay(40);
  assert.equal(tgLog.length,1);assert(tgLog[0].body.chat_id==='777000111'&&tgLog[0].body.text.includes('база займає'));
  await data(owner);const cur=await data(owner);await check('/api/data',200,put(owner,cur.rev,{...cur.data,salonName:'Тест'}));await delay(200);
  await stop();start();await ready();await data(owner);await delay(200);assert.equal(tgLog.length,1,'once a day, also after restart');
  assert((await check('/api/monitor',200,{cookie:owner}))[0].samples>=1);
  pass('Server monitoring: owner-only, thresholds validated, one Telegram alert per day');}
 {const json=x=>JSON.parse(JSON.stringify(x)),password='journal-test-only-444444';
  await check('/api/team',201,post({name:'zhurnal',password},owner));const worker=getCookie((await check('/api/login',200,post({name:'zhurnal',password})))[1]);
  let cur=await data(owner);const base=json(cur.data),day=C.add(C.dateKey(),21-C.day(C.dateKey()));
  base.clients.push({id:'jc',name:'Олена Журнал',phone:'0507770001'});
  const masterId=base.staff.find(C.bookable).id,service=base.services.find(x=>x.staffIds.includes(masterId));
  const free=C.free(base,masterId,day,service.duration);
  for(const [id,start] of [['j1',free[0]],['j2',free.find(x=>x>=free[0]+service.duration)]])base.bookings.push({id,clientId:'jc',staffId:masterId,serviceId:service.id,date:day,start,status:'booked',duration:service.duration,price:service.price,serviceName:service.name});
  await check('/api/data',200,put(owner,cur.rev,base));await check('/api/audit',200,{cookie:owner});
  assert.equal((await data(owner)).unread,0);assert.equal((await data(worker)).unread,undefined);tgLog.length=0;
  const cancel=async(who,id)=>{const v=await data(who),n=json(v.data);n.bookings.find(x=>x.id===id).status='cancelled';await check('/api/data',200,put(who,v.rev,n))};
  await cancel(worker,'j1');await cancel(worker,'j2');
  assert.equal((await data(owner)).unread,2);assert.equal(tgLog.length,0,'alerts wait to be grouped');
  for(let i=0;i<80&&!tgLog.length;i++)await delay(50);
  assert.equal(tgLog.length,1,'two actions, one message');const text=tgLog[0].body.text;
  assert(tgLog[0].body.chat_id==='777000111'&&text.split('\n').length===3&&/zhurnal: Скасовано запис: Олена Журнал, \d\d\.\d\d о \d\d:\d\d, майстер /.test(text)&&!text.includes('0507770001'),text);
  await check('/api/audit',403,{cookie:worker});
  const [j]=await check('/api/audit',200,{cookie:owner});assert(j.audit[0].who==='zhurnal'&&j.audit[0].items[0].important&&j.audit[0].at>j.seen);assert.equal((await data(owner)).unread,0);
  cur=await data(owner);const gone=json(cur.data);gone.bookings=gone.bookings.filter(x=>x.id!=='j1');await check('/api/data',200,put(owner,cur.rev,gone));
  const [j2]=await check('/api/audit',200,{cookie:owner});assert(j2.audit[0].who==='Власник'&&j2.audit[0].items[0].important&&j2.audit[0].items[0].text.startsWith('Видалено запис: Олена Журнал'));
  await delay(1800);assert.equal(tgLog.length,1,'the owner is not told about their own changes');
  await check('/api/monitor',200,{method:'PUT',cookie:owner,data:{chat:'777000111',limitMB:30,limitMs:60000,actions:false}});
  cur=await data(owner);const three=json(cur.data);three.bookings.push({...base.bookings.find(x=>x.id==='j1'),id:'j3'});await check('/api/data',200,put(owner,cur.rev,three));
  await cancel(worker,'j3');await delay(1800);assert.equal(tgLog.length,1,'alerts can be switched off');
  assert.equal((await data(owner)).unread,1);
  pass('Journal: plain-language lines with the person, important actions counted for the owner and grouped into one Telegram alert');}
 {const json=x=>JSON.parse(JSON.stringify(x)),cur=await data(owner),big=json(cur.data);
  for(let i=0;i<4500;i++)big.clients.push({id:'big'+i,name:'Клієнт',phone:'',note:'x'.repeat(2000)});
  assert(Buffer.byteLength(JSON.stringify(big))>8500000);
  await check('/api/data',200,put(owner,cur.rev,big));await check('/api/data',200,put(owner,cur.rev+1,cur.data));
  await check('/api/login',413,post({name:'owner',password:'x'.repeat(20000)}));
  pass('A database over 8 MB is still saved; before sign-in only small requests are read');}
 {const html=await (await request('/')).text();assert(html.includes('rel="manifest"')&&!fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8').includes('manifest'));
  const m=await request('/manifest.webmanifest');assert.equal(m.headers.get('content-type'),'application/manifest+json; charset=utf-8');
  const manifest=await m.json();assert(manifest.display==='standalone'&&manifest.start_url==='/');
  for(const i of manifest.icons)assert.equal((await request(i.src)).headers.get('content-type'),'image/png',i.src);
  const source=await (await request('/sw.js')).text(),files=JSON.parse(source.match(/FILES=(\[.*?\]),/)[1]);
  assert(!source.includes('__')&&files.includes('/')&&files.includes('/server-ui.js'));for(const f of files)assert.equal((await request(f)).status,200,f);
  // The worker is run with a fake cache and network to check what it keeps and what it shows offline.
  const stores=new Map(),listeners={};let online=true,answer;
  const caches={open:async n=>{if(!stores.has(n))stores.set(n,new Map());const s=stores.get(n);return {put:async(k,v)=>{s.set(k,v)},match:async k=>s.get(k)?.clone()}},delete:async n=>stores.delete(n)};
  const self={addEventListener:(k,f)=>listeners[k]=f};
  require('node:vm').runInNewContext(source,{self,caches,location:{origin:url},URL,Response,Request,fetch:async()=>{if(!online)throw TypeError('offline');return answer()}});
  const hit=async(route,method='GET')=>{let out;listeners.fetch({request:{url:url+route,method},respondWith:p=>out=p});return out};
  const reply=(body,status=200)=>{answer=()=>new Response(JSON.stringify(body),{status})};
  reply({rev:1,user:{name:'owner'}});await hit('/api/data');online=false;
  const copy=await hit('/api/data');assert(Number(copy.headers.get('X-Salon-Cached'))>0&&(await copy.json()).rev===1);
  assert.deepEqual(await (await hit('/api/session')).json(),{setup:false,user:{name:'owner'}});
  await assert.rejects(hit('/api/data','PUT'),/offline/);await assert.rejects(hit('/api/audit'),/offline/);
  await assert.rejects(hit('/api/logout','POST'),/offline/);await assert.rejects(hit('/api/data'),/offline/);
  for(const lost of [()=>reply({},401),()=>reply({setup:false,user:null})]){online=true;reply({rev:2,user:{}});await hit('/api/data');lost();await hit('/api/session');assert(!stores.has('salon-data'))}
  pass('Installable app: manifest, icons, versioned cache; offline shows the last data only until sign-out');}
 {const json=x=>JSON.parse(JSON.stringify(x)),start=json((await data(owner)).data),[{roles}]=await check('/api/team',200,{cookie:owner});
  const pw='supply-test-only-135790';await check('/api/team',201,post({name:'supplyqa',password:pw,role:'admin'},owner));
  const [,login]=await check('/api/login',200,post({name:'supplyqa',password:pw}));const sq=getCookie(login);
  const set=async on=>{const l=json(roles);l.find(r=>r.id==='admin').perms=Object.fromEntries(C.permKeys.map(k=>[k,on.includes(k)]));await check('/api/roles',200,{method:'PUT',cookie:owner,data:{roles:l}})};
  const own=async change=>{const v=await data(owner),x=json(v.data);change(x);await check('/api/data',200,put(owner,v.rev,x))};
  const seed=C.sample();for(const a of seed.bookings)if(a.serviceId==='classic'&&a.date>=C.dateKey())a.status='done';
  seed.supplies=[{id:'oil',name:'Олія',uses:10,since:C.dateKey()}];seed.services[0].supplyId='oil';seed.supplyTracking=true;
  await own(x=>{for(const k of Object.keys(x))delete x[k];Object.assign(x,seed)});
  const month=C.dateKey().slice(0,7),range='/api/report?from='+month+'-01&to='+C.monthDays(month).at(-1);
  await set(['bookView','bookOwn']);
  let v=await data(sq);assert(!('supplies' in v.data)&&!('supplyUsed' in v.data));await check(range,403,{cookie:sq});await check(range,401);
  let x=json(v.data);x.supplies=[{id:'h',name:'Чуже'}];await check('/api/data',403,put(sq,v.rev,x));
  await set(['bookView','bookOwn','supplyView']);v=await data(sq);
  assert(v.data.supplies.length===1&&v.data.bookings.length===0&&v.data.supplyUsed.oil.used===3,'the count comes from the server when the role does not see every booking');
  x=json(v.data);x.supplies[0].buy=true;await check('/api/data',403,put(sq,v.rev,x));
  await set(['bookView','bookOwn','supplyView','supplyEdit']);v=await data(sq);x=json(v.data);x.supplies[0].buy=true;await check('/api/data',200,put(sq,v.rev,x));
  v=await data(sq);x=json(v.data);x.supplyTracking=false;await check('/api/data',403,put(sq,v.rev,x));
  const full=(await data(owner)).data;assert(full.supplies[0].buy&&full.bookings.length===seed.bookings.length&&!('supplyUsed' in full));
  pass('Supplies need their own right (403 without it); settings are the owner’s; counts survive a partial view');
  await check(range,403,{cookie:sq});await set(['economy']);
  const csv=(await check(range,200,{cookie:sq}))[0].csv;assert(csv.startsWith('\ufeff')&&csv.includes('Марія Левчук'));
  await check('/api/report?from=2026-02-01&to=2026-01-01',422,{cookie:owner});
  pass('The report CSV is served only to roles with the economy right');
  await check('/api/roles',200,{method:'PUT',cookie:owner,data:{roles}});await check('/api/team/disable',200,post({name:'supplyqa'},owner));
  await own(y=>{for(const k of Object.keys(y))delete y[k];Object.assign(y,start)});}
 await onlineBooking();
 // REC-01 і UNDO-01 на сервері: серія з накладанням лише з правом і вимикачем; відмінити можна лише власну свіжу зміну.
 {const json=x=>JSON.parse(JSON.stringify(x)),start=(await data(owner)).data,{roles}=(await check('/api/team',200,{cookie:owner}))[0];
  const save=async(cookie,change,code=200)=>{const v=await data(cookie),x=json(v.data);change(x);await check('/api/data',code,put(cookie,v.rev,x))};
  const set=perms=>check('/api/roles',200,{method:'PUT',cookie:owner,data:{roles:[...roles,{id:'rec',name:'Серії',perms:Object.fromEntries(C.permKeys.map(k=>[k,perms.includes(k)]))}]}});
  await set(['bookView']);await check('/api/team',201,post({name:'recqa',password:assistantPassword,role:'rec'},owner));
  const u=getCookie((await check('/api/login',200,post({name:'recqa',password:assistantPassword})))[1]);
  const d=C.add(C.dateKey(),21-C.day(C.dateKey())),seed=C.sample();
  const visit=(id,date,extra)=>({id,clientId:'n1',staffId:'ma',serviceId:'classic',date,start:600,status:'booked',duration:60,price:950,serviceName:'Класичний масаж',...extra});
  seed.bookings=[visit('busy',C.add(d,7))];
  await save(owner,x=>{for(const k of Object.keys(x))delete x[k];Object.assign(x,seed)});
  const series=(n,id='s1')=>x=>x.bookings.push(...C.seriesDates(d,1,'week',n).map((date,i)=>visit(id+i,date,{series:id})));
  await save(owner,series(3),422);await set(['bookView','bookEdit']);await save(u,x=>{x.recurring=true},403);await save(owner,x=>{x.recurring=true});
  await set(['bookView']);await save(u,series(3),403);await set(['bookView','bookEdit']);
  await save(u,x=>x.bookings.push(visit('over',C.add(d,7))),422);await save(u,series(13),422);await save(u,series(3));
  assert.equal(C.impacted((await data(owner)).data).length,2);
  await save(owner,x=>{x.bookings.find(a=>a.id==='s10').note='не чіпає накладені'});
  pass('A series may overlap: booking right and the owner switch are required, an ordinary overlap is still refused');
  await set(['bookView','bookCancel']);const was=json((await data(u)).data.bookings.find(a=>a.id==='s11'));
  const put1=status=>x=>{x.bookings.find(a=>a.id==='s11').status=status};
  await save(u,put1('cancelled'));await save(u,put1('booked'));assert.deepEqual((await data(u)).data.bookings.find(a=>a.id==='s11'),was);
  await save(u,put1('cancelled'));await save(owner,x=>{x.bookings.find(a=>a.id==='s11').note='чужа зміна'});await save(u,put1('booked'),403);
  pass('Undo works with the right of the action itself and is refused after someone else’s change');
  await check('/api/team/role',200,post({name:'recqa',role:'cleaner'},owner));await check('/api/roles',200,{method:'PUT',cookie:owner,data:{roles}});await check('/api/team/disable',200,post({name:'recqa'},owner));
  await save(owner,y=>{for(const k of Object.keys(y))delete y[k];Object.assign(y,start)});}
 const bt=spawn(process.execPath,['--expose-internals',path.join(__dirname,'qa-browser.cjs')],{env:{...process.env,SALON_TEST_ORIGIN:url},stdio:'inherit',windowsHide:true});
 const bc=await new Promise(r=>bt.once('exit',r));assert.equal(bc,0,'Browser tests');
 console.log('PASS '+out.length);
})().catch(e=>{console.error(e.stack);process.exitCode=1}).finally(()=>{if(child&&child.exitCode===null)child.kill()});

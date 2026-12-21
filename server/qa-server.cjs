'use strict';
const Core0=require('../core.js');
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process'),net=require('node:net');
const C=require('../core.js'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'salon-server-test-'));
const out=[],delay=ms=>new Promise(r=>setTimeout(r,ms));let child;
const pass=s=>{out.push(s);console.log(out.length+'. '+s)};
async function port(){const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p}
(async()=>{const p=await port(),url='http://127.0.0.1:'+p;
 function start(){child=spawn(process.execPath,[path.join(__dirname,'server.cjs')],{env:{...process.env,SALON_DATA_DIR:dir,SALON_HOST:'127.0.0.1',SALON_PORT:String(p),SALON_ORIGIN:url,SALON_TLS_CERT:'',SALON_TLS_KEY:''},stdio:'ignore',windowsHide:true})}
 async function stop(){if(child.exitCode===null&&!child.signalCode){const done=new Promise(r=>child.once('exit',r));child.kill();await done}}
 const request=async(route,{method='GET',cookie='',data,origin=url}={})=>{const h={};if(cookie)h.cookie=cookie;if(method!=='GET'){h.origin=origin;h['Content-Type']='application/json'}
 return fetch(url+route,{method,headers:h,body:method==='GET'?undefined:JSON.stringify(data??{})})};
 async function ready(){for(let i=0;i<90;i++){try{if((await request('/api/session')).ok)return}catch{}await delay(80)}throw Error('No server')}
 async function check(route,code,opts){const r=await request(route,opts);const j=await r.json();assert.equal(r.status,code,JSON.stringify(j));return [j,r]}
 const post=(data,cookie)=>({method:'POST',data,cookie});
 const put=(cookie,rev,data)=>({method:'PUT',data:{rev,data},cookie});
 const data=async(cookie)=>(await check('/api/data',200,{cookie}))[0];
 const getCookie=r=>r.headers.get('set-cookie').split(';')[0];
 const ownerPassword='owner-test-only-246810',assistantPassword='reception-test-only-246810';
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
  pass('Expenses and pay rates are owner-only and validated on server');}
 {const Core=require('../core.js'),s=Core.empty();s.staff=[{id:'p',name:'P',color:'#112233',rate:100,percent:20,week:Array.from({length:7},()=>Core.row(600,1080,Core.row(780,840))),overrides:{}}];
  s.services=[{id:'a',name:'A',duration:60,price:1000,staffIds:['p']}];s.clients=[{id:'c',name:'C',phone:'0501234567'}];
  s.bookings=[['2026-11-02','done'],['2026-11-03','done'],['2026-11-03','cancelled'],['2026-11-04','booked']].map(([date,status],i)=>({id:'b'+i,date,clientId:'c',staffId:'p',serviceId:'a',start:600+i*60,status,duration:60,serviceName:'A',price:1000}));
  s.expenses=[{id:'e',date:'2026-11-10',category:'Оренда',amount:500,note:''}];assert(Core.valid(s));
  const e=Core.econ(s,'2026-11','2026-12-01'),p=e.staff[0];
  assert.equal(p.minutes,25*7*60);assert.equal(p.base,25*7*100);assert.equal(p.revenue,2000);assert.equal(p.share,400);assert.equal(p.pay,p.base+400);assert.equal(e.pending,1);assert.equal(e.profit,2000-p.pay-500);
  assert.equal(Core.econ(s,'2026-11','2026-11-05').staff[0].minutes,4*7*60);
  pass('Pay = hours x rate + percent of completed services; cancelled and unfinished bookings excluded');}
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
  {const month=d.slice(0,7),want=C.econ(cur.data,month).staff.find(x=>x.id==='ma');assert(want.rate);
   for(const q of ['','&id=ol','&card=ol&staffId=ol']){const [r]=await check('/api/pay?month='+month+q,200,{cookie:mc});assert.deepEqual(r,{pay:want})}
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
  await check('/api/roles',200,{method:'PUT',cookie:owner,data:{roles}});
  cur=await data(owner);const bye=JSON.parse(JSON.stringify(cur.data));bye.staff.find(m=>m.id==='hired').left=C.dateKey();
  await check('/api/data',200,put(owner,cur.rev,bye));
  await check('/api/data',401,{cookie:hc});await check('/api/login',401,post({name:'halyna',password:pw}));
  assert((await data(owner)).data.staff.some(m=>m.id==='hired'&&m.left));
  assert.equal(C.staffShift(bye,'hired',C.add(C.dateKey(),7)),null);
  pass('Dismissal closes the account and keeps the card; only the owner adds or dismisses');}
 const newPassword='reception-changed-135790',change=(current,password)=>post({current,password},desk);
 const [,second]=await check('/api/login',200,post({name:'reception',password:assistantPassword}));
 await check('/api/password',401,post({current:assistantPassword,password:newPassword}));
 await check('/api/password',403,change('wrong-password-here',newPassword));await check('/api/password',422,change(assistantPassword,'short'));await check('/api/password',422,change(assistantPassword,assistantPassword));
 const oldDesk=desk,[,changed]=await check('/api/password',200,change(assistantPassword,newPassword));desk=getCookie(changed);
 await check('/api/data',200,{cookie:desk});await check('/api/data',401,{cookie:oldDesk});await check('/api/data',401,{cookie:getCookie(second)});await check('/api/data',200,{cookie:owner});
 await check('/api/login',401,post({name:'reception',password:assistantPassword}));await check('/api/login',200,post({name:'reception',password:newPassword}));
 pass('Password change needs the current password and signs out other devices of that account only');
 await check('/api/team/disable',200,post({name:'reception'},owner));await check('/api/data',401,{cookie:desk});pass('Disabling an account immediately revokes its active session');
 await stop();start();await ready();await check('/api/data',401,{cookie:owner});
 const [,r]=await check('/api/login',200,post({name:'owner',password:ownerPassword}));owner=getCookie(r);
 assert((await data(owner)).data.bookings.some(a=>a.id.startsWith('parallel-')));pass('Restart preserves records without preserving sessions');
 const bt=spawn(process.execPath,['--expose-internals',path.join(__dirname,'qa-browser.cjs')],{env:{...process.env,SALON_TEST_ORIGIN:url},stdio:'inherit',windowsHide:true});
 const bc=await new Promise(r=>bt.once('exit',r));assert.equal(bc,0,'Browser tests');
 console.log('PASS '+out.length);
})().catch(e=>{console.error(e.stack);process.exitCode=1}).finally(()=>{if(child&&child.exitCode===null)child.kill()});

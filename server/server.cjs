'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),https=require('node:https'),crypto=require('node:crypto');
const {promisify}=require('node:util');
const derive=promisify(crypto.scrypt);
const Core=require('../core.js'),Telegram=require('./telegram.cjs');
const root=__dirname, web=path.join(root,'..'), directory=path.resolve(process.env.SALON_DATA_DIR||path.join(root,'server-data'));
const host=process.env.SALON_HOST||'127.0.0.1',port=Number(process.env.SALON_PORT||8768);
const tls=Boolean(process.env.SALON_TLS_CERT&&process.env.SALON_TLS_KEY);
const local=host==='127.0.0.1'||host==='::1';
const origin=process.env.SALON_ORIGIN||(tls?'https':'http')+'://'+(host.includes(':')?'['+host+']':host)+':'+port;
if(!Number.isInteger(port)||port<1||port>65535||new URL(origin).origin!==origin||new URL(origin).protocol!==(tls?'https:':'http:'))throw Error('Неправильна адреса сервера.');
if(!local&&!tls)throw Error('Для доступу з іншого комп’ютера потрібен HTTPS. Сервер не запущено.');
const emit=(text)=>console.log(text);
fs.mkdirSync(directory,{recursive:true,mode:0o700});
const backupDir=path.join(directory,'backups');fs.mkdirSync(backupDir,{recursive:true,mode:0o700});
const file=path.join(directory,'state.json'),setupFile=path.join(directory,'setup-code.txt'),lock=path.join(directory,'server.pid');
let fd;
try{fd=fs.openSync(lock,'wx',0o600)}catch(e){
 if(e.code!=='EEXIST')throw e;const pid=Number(fs.readFileSync(lock,'utf8'));if(!Number.isInteger(pid)||pid<2)throw Error('Перевірте блокування у server-data.');
 try{process.kill(pid,0);throw Error('Цю базу вже використовує сервер.')}catch(er){if(er.code!=='ESRCH')throw er}
 fs.unlinkSync(lock);fd=fs.openSync(lock,'wx',0o600)
}
fs.writeFileSync(fd,String(process.pid));fs.closeSync(fd);
process.on('exit',()=>{try{if(fs.readFileSync(lock,'utf8')===String(process.pid))fs.unlinkSync(lock)}catch{}});
for(const s of ['SIGTERM','SIGINT'])process.on(s,()=>process.exit(0));
const tmp=(f)=>f+'.'+crypto.randomBytes(8).toString('hex')+'.tmp';
function atomic(f,v){const t=tmp(f),n=fs.openSync(t,'wx',0o600);try{fs.writeFileSync(n,v,'utf8');fs.fsyncSync(n)}finally{fs.closeSync(n)}try{fs.renameSync(t,f)}catch(e){try{fs.unlinkSync(t)}catch{}throw e}}
function json(f){return JSON.parse(fs.readFileSync(f,'utf8'))}
let state=fs.existsSync(file)?json(file):{rev:0,data:Core.empty(),users:[],audit:[]};
if(!Number.isSafeInteger(state.rev)||!Core.valid(state.data)||!Array.isArray(state.users)||!Array.isArray(state.audit))throw Error('База пошкоджена. Не перезаписую; відновіть з копії.');
state.roles??=Core.defaultRoles();
state.telegram??=Telegram.defaults();
for(const u of state.users)if(u.role==='reception')u.role='admin';
for(const r of state.roles){r.perms.mailing??=false;r.perms.certView??=r.id==='admin';r.perms.certEdit??=r.id==='admin'}
if(!Core.validRoles(state.roles))throw Error('База пошкоджена. Не перезаписую; відновіть з копії.');
if(!fs.existsSync(file))atomic(file,JSON.stringify(state));
let setupCode=!state.users.length?(fs.existsSync(setupFile)?fs.readFileSync(setupFile,'utf8').trim():crypto.randomBytes(18).toString('hex')):'';
if(setupCode&&!fs.existsSync(setupFile))atomic(setupFile,setupCode+'\n');
if(!setupCode&&fs.existsSync(setupFile))fs.unlinkSync(setupFile);
// Journal lines name the record only: no phones, notes or passwords.
function changes(prev,next){
 const out=[],add=(type,text)=>out.push({type,text});
 const diff=(key,fn)=>{const old=new Map((prev[key]||[]).map(x=>[x.id,x]));
  for(const x of next[key]||[]){const o=old.get(x.id);old.delete(x.id);if(!o)fn('Додано',x);else if(!same(o,x))fn('Змінено',x,o)}
  for(const x of old.values())fn('Видалено',x)};
 diff('clients',(v,x)=>add('clients',v+' клієнта: '+(x.name||x.phone)));
 diff('bookings',(v,x,o)=>add('bookings',v+' запис: '+x.date+' '+Core.time(x.start)+', '+([...next.staff,...prev.staff].find(m=>m.id===x.staffId)?.name||'?')+(o&&o.status!==x.status?' ('+Core.statuses[x.status]+')':'')));
 diff('staff',(v,x,o)=>{const plain=({week,weekHistory,overrides,...m})=>m;
  if(!o||!same(plain(o),plain(x)))add('staff',(x.left&&!o?.left?'Звільнено':v)+' працівника: '+x.name+(o&&o.login!==x.login?' (доступ: '+(x.login||'немає')+')':''));
  if(o&&!same([o.week,o.overrides],[x.week,x.overrides]))add('schedule','Змінено графік: '+x.name)});
 diff('mailings',(v,x)=>add('mailings',v+' розсилку: '+x.name));
 diff('certificates',(v,x,o)=>add('certificates',v+' сертифікат: '+x.code+(x.uses?.length>(o?.uses?.length||0)?' (списання)':'')));
 diff('services',(v,x)=>add('services',v+' послугу: '+x.name));
 diff('expenses',(v,x)=>add('expenses',v+' витрату: '+x.category+', '+x.amount+' ('+x.date+')'));
 if(!same(prev.payouts,next.payouts))add('expenses','Змінено позначки «Віддано» за зарплату');
 if(!same(prev.hours,next.hours))add('schedule','Змінено години салону');
 if(!same(prev.shift,next.shift))add('schedule','Змінено стандартну зміну');
 if(!same([prev.clientTags,prev.clientFields],[next.clientTags,next.clientFields]))add('clients','Змінено теги та поля клієнтів');
 if(!same(prev.cardFields,next.cardFields))add('bookings','Змінено вміст картки запису в календарі');
 return out;
}
function commit(n,by,event,items=[]){
 const entry={at:new Date().toISOString(),by,event};
 if(items.length)entry.items=items.slice(0,20);
 if(items.length>20)entry.more=items.length-20;
 n.audit=[...state.audit,entry].slice(-800);
 // Save the last good copy before replacing the only working state.
 const stamp=new Date().toISOString().replace(/[:.]/g,'-');
 const backup='snapshot-'+stamp+'-'+crypto.randomBytes(4).toString('hex')+'.json';
 atomic(path.join(backupDir,backup),JSON.stringify(state));
 atomic(file,JSON.stringify(n));state=n;
 try{const files=fs.readdirSync(backupDir).filter(x=>/^snapshot-[\dTA-Z-]+-[\da-f]{8}\.json$/.test(x)).sort().reverse();for(const name of files.slice(40))fs.unlinkSync(path.join(backupDir,name))}catch(e){console.error('Backup retention:',e.code)}
}
const sessions=new Map(), failures=new Map(), expiry=8*3600000;
const prune=setInterval(()=>{const now=Date.now();for(const [k,v] of sessions)if(v.until<=now)sessions.delete(k);for(const [k,v] of failures)if(v.until<=now)failures.delete(k)},90000);prune.unref();
const username=x=>String(x||'').trim().toLowerCase();
const checkName=x=>/^[a-z0-9][a-z0-9_.-]{2,31}$/.test(x);
const longEnough=x=>typeof x==='string'&&x.length>=12&&x.length<=160;
async function account(name,password,role){const salt=crypto.randomBytes(16).toString('hex');return {name,role,salt,hash:(await derive(password,salt,64)).toString('hex'),created:new Date().toISOString(),enabled:true}}
async function newAccount(raw,password,role){
 const name=username(raw);
 if(!checkName(name)||!longEnough(password))fail(422,'Логін: 3–32 латинські символи; пароль: не менше 12 символів.');
 if(!state.roles.some(r=>r.id===role))fail(422,'Такої ролі немає.');
 return account(name,password,role);
}
// Checked after hashing, right before the commit. Disabled accounts keep their login but free their place.
function checkFree(name){
 if(state.users.some(x=>x.name===name))fail(409,'Цей логін уже існує.');
 if(state.users.filter(x=>x.enabled).length>=35)fail(422,'До 35 акаунтів на один салон.');
}
const cookieName=tls?'__Host-salon':'salon';
function cookie(token,age){return cookieName+'='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(tls?'; Secure':'')}
function tokenFor(req){return (req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1)||''}
function userFor(req){const s=sessions.get(tokenFor(req));return s&&s.until>Date.now()?state.users.find(u=>u.name===s.name&&u.enabled):null}
function session(req,res,u){const old=tokenFor(req);if(old)sessions.delete(old);const key=crypto.randomBytes(32).toString('hex');sessions.set(key,{name:u.name,until:Date.now()+expiry});res.setHeader('Set-Cookie',cookie(key,expiry/1000));return publicUser(u)}
const permsOf=who=>who.role==='owner'?Object.fromEntries(Core.permKeys.map(k=>[k,k!=='bookOwn'])):state.roles.find(r=>r.id===who.role)?.perms||{};
const cardOf=(data,who)=>data.staff.find(m=>m.login===who.name)?.id||'';
const publicUser=who=>({name:who.name,role:who.role,perms:permsOf(who),card:cardOf(state.data,who)});
function fail(status,message){const e=Error(message);e.status=status;throw e}
function respond(res,status,body){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(body))}
const config=new URL(origin);
const allowedHost=new Set([config.host.toLowerCase()]);
if(local&&!tls&&host==='127.0.0.1')allowedHost.add('localhost:'+port);
const asset=(name,type,base=web)=>[path.join(base,name),type+'; charset=utf-8'];
const staticFiles={'/':asset('index.html','text/html'),'/styles.css':asset('styles.css','text/css'),'/theme.js':asset('theme.js','text/javascript'),'/core.js':asset('core.js','text/javascript'),'/server-ui.js':asset('server-ui.js','text/javascript',root)};
// The interface scripts are exactly those index.html lists.
for(const [,name] of fs.readFileSync(path.join(web,'index.html'),'utf8').matchAll(/src="(app\/[\w\/-]+\.js)"/g))staticFiles['/'+name]=asset(name,'text/javascript');
function verifyOrigin(req){
 const matching=req.headers.origin===origin||(local&&!tls&&host==='127.0.0.1'&&req.headers.origin==='http://localhost:'+port);
 if(!matching||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))fail(403,'Запит не з цього сайту.');
}
async function body(req){
 if(Number(req.headers['content-length']||0)>8000000)fail(413,'Занадто великий запит.');
 const chunks=[];let total=0;for await(const chunk of req){total+=chunk.length;if(total>8000000)fail(413,'Занадто великий запит.');chunks.push(chunk)}
 let b;try{b=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{fail(400,'Некоректні дані.')}
 if(!b||typeof b!=='object'||Array.isArray(b))fail(400,'Некоректні дані.');return b;
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// What a role may not see never leaves the server. The result stays a valid database.
// The mask depends on the stored order only, so it stays the same while the visible set changes.
const masked=(c,i)=>({id:c.id,name:c.name,phone:'000'+String(i).padStart(7,'0')});
function visible(data,who){
 if(who.role==='owner')return data;
 const p=permsOf(who),mine=cardOf(data,who);
 const bookings=p.economy||p.bookView&&!p.bookOwn?data.bookings:p.bookView?data.bookings.filter(a=>a.staffId===mine):[];
 const everyone=p.economy||p.teamView||p.serviceEdit||p.bookView&&!p.bookOwn;
 // Contacts are for those who see the team; everyone keeps their own.
 const staff=(everyone?data.staff:data.staff.filter(m=>m.id===mine)).map(m=>{const v={...m};if(!p.economy){delete v.rate;delete v.percent;delete v.payHistory}if(!p.teamView&&m.id!==mine){delete v.phone;delete v.telegram;delete v.tgChat}return v});
 const ids=new Set(staff.map(m=>m.id)),used=new Set(bookings.map(a=>a.clientId));
 // Without client access only the names behind visible bookings are sent; phones are masked.
 const clients=p.clientView?data.clients:data.clients.map(masked).filter(c=>used.has(c.id));
 const {expenses,payouts,...rest}=data;
 if(!p.clientView){delete rest.clientTags;delete rest.clientFields}
 if(!p.mailing)delete rest.mailings;
 if(!p.certView)delete rest.certificates;
 return {...rest,staff,clients,bookings,services:data.services.map(x=>({...x,staffIds:x.staffIds.filter(i=>ids.has(i))})),...(p.economy&&expenses?{expenses}:{}),...(p.economy&&payouts?{payouts}:{})};
}
// A non-owner's save is applied change by change on top of the stored data, so hidden records and values survive.
function merge(data,who,sent){
 const p=permsOf(who),seen=visible(data,who),mine=cardOf(data,who),deny=()=>fail(403,'Ваша роль не дозволяє цю зміну.');
 if(!['hours','hoursHistory','shift','demo','version','clientTags','clientFields','cardFields'].every(k=>same(seen[k],sent[k])))deny();
 const apply=(key,change,unchanged=()=>false)=>{
  const list=sent[key];if(!Array.isArray(list)||!list.every(x=>x&&typeof x==='object'))deny();
  const view=new Map(seen[key].map(x=>[x.id,x])),next=new Map(data[key].map(x=>[x.id,x])),got=new Set(list.map(x=>x.id));
  if(got.size!==list.length||!seen[key].every(x=>got.has(x.id)))deny();
  for(const x of list){const v=view.get(x.id);if(v&&same(v,x)||!v&&unchanged(x))continue;if(!v&&next.has(x.id))deny();next.set(x.id,change(x,v,next.get(x.id)))}
  return [...next.values()];
 };
 // A browser may still hold a masked client whose booking has just moved to another one.
 const stale=x=>!p.clientView&&data.clients.some((c,i)=>same(masked(c,i),x));
 // Archiving and restoring are the owner's: the flag must stay as stored.
 const clients=apply('clients',(x,v,old)=>p.clientEdit&&x.archived===old?.archived?x:deny(),stale);
 const bookings=apply('bookings',(x,v)=>{
  if(p.bookOwn&&(!mine||x.staffId!==mine||v&&v.staffId!==mine))deny();
  const cancel=x.status==='cancelled'&&v?.status!=='cancelled';
  if(cancel&&!p.bookCancel)deny();
  const mark=p.bookOwn&&v&&['done','noshow'].includes(x.status)&&Core.active(v)&&same({...v,status:x.status},x);
  if(!(cancel&&v&&same({...v,status:x.status},x))&&!mark&&!p.bookEdit)deny();
  // Price, name and length feed revenue and pay: they come from the booking or the service, never from the browser.
  const kept=v&&v.serviceId===x.serviceId,from=kept?v:data.services.find(y=>y.id===x.serviceId);
  if(!from||x.price!==from.price||x.duration!==from.duration||x.serviceName!==(kept?from.serviceName:from.name))deny();
  return x;
 });
 const staff=apply('staff',(x,v,old)=>{
  // New cards come with an account, and dismissal closes it: both are the owner's.
  if(!v||!p.teamEdit||x.login!==v.login||x.left!==v.left||x.priority!==v.priority||x.hidden!==v.hidden||!p.economy&&(x.rate||x.percent))deny();
  // The history of schedules and rates is written here, not taken from the browser.
  const y=Core.keepSchedule(old,x,'week');
  if(p.economy)return Core.keepRates(old,y);
  const {rate,percent,payHistory,...rest}=y;
  return {...rest,...Object.fromEntries(['rate','percent','payHistory'].filter(k=>old[k]!==undefined).map(k=>[k,old[k]]))};
 });
 const services=apply('services',(x,v,old)=>{
  if(!p.serviceEdit&&!(p.teamEdit&&v&&same({...v,staffIds:x.staffIds},x))||!Array.isArray(x.staffIds))deny();
  const shown=new Set(seen.staff.map(m=>m.id));
  return {...x,staffIds:[...x.staffIds,...(old?.staffIds.filter(i=>!shown.has(i))||[])]};
 });
 const next={...data,clients,bookings,staff,services};
 if(!same(seen.expenses,sent.expenses)){if(!p.economy)deny();next.expenses=sent.expenses}
 if(!same(seen.mailings,sent.mailings)){if(!p.mailing)deny();next.mailings=sent.mailings}
 if(!same(seen.certificates,sent.certificates)){if(!p.certEdit)deny();next.certificates=sent.certificates}
 if(!same(seen.payouts,sent.payouts)){if(!p.economy)deny();next.payouts=sent.payouts}
 return next;
}
function checkCalendar(next,prev){
 if(!Core.valid(next))fail(422,'Некоректні дані календаря.');
 const current=new Map(prev.bookings.map(x=>[x.id,x]));
 for(const a of next.bookings){
  const old=current.get(a.id);
  if(!Core.occupies(a))continue;
  const changed=!old||!Core.occupies(old)||['date','staffId','start','duration','serviceId'].some(k=>old[k]!==a[k]);
  if(changed){
   const msg=Core.slotProblem(next,a);if(msg)fail(422,msg);
   if((!old||old.staffId!==a.staffId||old.serviceId!==a.serviceId)&&!next.services.find(x=>x.id===a.serviceId).staffIds.includes(a.staffId))fail(422,'Майстер не виконує цю послугу.');
  }
 }
}
async function route(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
 if(tls)res.setHeader('Strict-Transport-Security','max-age=31536000');
 try{
  if(!allowedHost.has(String(req.headers.host||'').toLowerCase()))fail(421,'Адреса сервера не збігається.');
  const u=new URL(req.url,origin),p=u.pathname,method=req.method;
  if(method==='GET'&&Object.hasOwn(staticFiles,p)){const [n,t]=staticFiles[p];let v=fs.readFileSync(n);if(p==='/')v=v.toString('utf8').replaceAll('<script defer src="app/','<script type="text/plain" data-src="app/').replace('src="core.js"></script>','src="core.js"></script><script defer src="server-ui.js"></script>');res.writeHead(200,{'Content-Type':t});return res.end(v)}
  if(method==='GET'&&p==='/api/session'){const who=userFor(req);return respond(res,200,{setup:!state.users.length,user:who?publicUser(who):null})}
  if(!p.startsWith('/api/'))fail(404,'Не знайдено.');
  const mut=method==='POST'||method==='PUT';
  if(mut)verifyOrigin(req);
  const ip=req.socket.remoteAddress;
  const limit=()=>{const x=failures.get(ip);if(x&&x.until>Date.now()&&x.n>=8)fail(429,'Забагато спроб. Зачекайте 10 хвилин.')};
  const mark=()=>{const x=failures.get(ip);failures.set(ip,x&&x.until>Date.now()?{...x,n:x.n+1}:{n:1,until:Date.now()+600000})};
  if(method==='POST'&&(p==='/api/login'||p==='/api/setup')){
   limit();
   const b=await body(req);const name=username(b.name);
   if(p==='/api/setup'){
    if(state.users.length)fail(409,'Власник уже налаштований.');
    if(!setupCode||typeof b.code!=='string'||!/^[a-f0-9]{36}$/.test(b.code)||b.code.length!==setupCode.length||!crypto.timingSafeEqual(Buffer.from(b.code,'utf8'),Buffer.from(setupCode,'utf8'))){mark();fail(403,'Неправильний код налаштування.')}
    if(!checkName(name)||!longEnough(b.password))fail(422,'Логін: 3–32 латинські символи; пароль: не менше 12 символів.');
    const owner=await account(name,b.password,'owner');
    if(state.users.length)fail(409,'Власник уже налаштований.');
    commit({...state,users:[owner]},name,'owner-created');
    setupCode='';try{fs.unlinkSync(setupFile)}catch{}
    failures.delete(ip);return respond(res,201,session(req,res,owner));
   }
   const x=state.users.find(v=>v.name===name&&v.enabled);
   if(typeof b.password!=='string'||b.password.length>160){mark();fail(401,'Невірний логін або пароль.')}
   const h=await derive(b.password,x?.salt||'fixed-unmatched-salon-login',64);
   if(!x||!crypto.timingSafeEqual(h,Buffer.from(x.hash,'hex'))||!state.users.find(u=>u.name===x.name&&u.enabled&&u.hash===x.hash)){mark();fail(401,'Невірний логін або пароль.')}
   failures.delete(ip);return respond(res,200,session(req,res,x));
  }
  const who=userFor(req);if(!who)fail(401,'Потрібно увійти.');
  if(method==='POST'&&p==='/api/logout'){sessions.delete(tokenFor(req));res.setHeader('Set-Cookie',cookie('',0));return respond(res,200,{ok:true})}
  if(method==='POST'&&p==='/api/password'){
   limit();
   const b=await body(req);
   if(typeof b.current!=='string'||b.current.length>160||!crypto.timingSafeEqual(await derive(b.current,who.salt,64),Buffer.from(who.hash,'hex'))){mark();fail(403,'Поточний пароль неправильний.')}
   if(!longEnough(b.password))fail(422,'Новий пароль: від 12 до 160 символів.');
   if(b.password===b.current)fail(422,'Новий пароль має відрізнятися від поточного.');
   const {salt,hash}=await account(who.name,b.password,who.role);
   // The account may have been disabled or changed while the hash was computed.
   if(userFor(req)?.hash!==who.hash)fail(401,'Потрібно увійти.');
   commit({...state,users:state.users.map(x=>x.name===who.name?{...x,salt,hash}:x)},who.name,'password-changed');
   for(const [key,v] of sessions)if(v.name===who.name)sessions.delete(key);
   failures.delete(ip);session(req,res,who);return respond(res,200,{ok:true});
  }
  if(method==='GET'&&p==='/api/data')return respond(res,200,{rev:state.rev,data:visible(state.data,who),user:publicUser(who)});
  // Own pay only: the card comes from the session, never from the request.
  if(method==='GET'&&p==='/api/pay'){
   const month=u.searchParams.get('month'),mine=cardOf(state.data,who);
   if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))fail(422,'Некоректний місяць.');
   if(!mine)fail(404,'До акаунта не прив’язана картка працівника.');
   return respond(res,200,{pay:Core.econ(state.data,month).staff.find(x=>x.id===mine)||null});
  }
  if(method==='PUT'&&p==='/api/data'){
   const b=await body(req);
   let person;
   if(b.account!==undefined){
    if(who.role!=='owner')fail(403,'Доступно лише власнику.');
    person=await newAccount(b.account?.name,b.account?.password,b.account?.role);
   }
   if(!userFor(req))fail(401,'Потрібно увійти.');
   if(b.rev!==state.rev)fail(409,'Інший працівник уже змінив дані. Оновлено базу; перевірте та збережіть ще раз.');
   if(!b.data||typeof b.data!=='object')fail(422,'Некоректні дані календаря.');
   let next=b.data;
   if(who.role!=='owner')next=merge(state.data,who,b.data);
   checkCalendar(next,state.data);
   const items=changes(state.data,next);
   let users=state.users;
   if(person){
    const had=new Set(state.data.staff.map(m=>m.id));
    if(!next.staff.some(m=>!had.has(m.id)&&m.login===person.name))fail(422,'Акаунт створюється разом з новою карткою працівника.');
    checkFree(person.name);users=[...users,person];items.push({type:'accounts',text:'Створено акаунт: '+person.name});
   }
   const gone=new Set(next.staff.filter(m=>m.left&&m.login).map(m=>m.login));
   const closed=users.filter(u=>u.enabled&&u.role!=='owner'&&gone.has(u.name)).map(u=>u.name);
   users=users.map(u=>closed.includes(u.name)?{...u,enabled:false}:u);
   items.push(...closed.map(n=>({type:'accounts',text:'Відключено акаунт: '+n})));
   if(!person&&!closed.length&&same(state.data,next))return respond(res,200,{rev:state.rev});
   const before=state.data;
   commit({...state,rev:state.rev+1,data:next,users},who.name,'calendar-update',items);
   Telegram.notify(state.telegram,before,next);
   for(const [key,v] of sessions)if(closed.includes(v.name))sessions.delete(key);
   return respond(res,200,{rev:state.rev});
  }
  if(who.role!=='owner')fail(403,'Доступно лише власнику.');
  if(method==='GET'&&p==='/api/audit')return respond(res,200,{audit:[...state.audit].reverse()});
  if(method==='GET'&&p==='/api/team')return respond(res,200,{users:state.users.map(({name,role,enabled})=>({name,role,enabled})),roles:state.roles});
  if(p==='/api/telegram'&&method==='GET')return respond(res,200,Telegram.publicConfig(state.telegram));
  if(p==='/api/telegram'&&method==='PUT'){
   const cfg=Telegram.merge(state.telegram,await body(req));if(!cfg)fail(422,'Перевірте токен бота та ідентифікатор чату.');
   commit({...state,telegram:cfg},who.name,'telegram-updated',[{type:'accounts',text:'Змінено налаштування сповіщень Telegram'}]);
   return respond(res,200,Telegram.publicConfig(cfg));
  }
  if(p==='/api/telegram/test'&&method==='POST'){
   const c=state.telegram;if(!c.token||!c.chat)fail(422,'Спершу збережіть токен і чат.');
   try{await Telegram.send(c.token,c.chat,'✅ Тестове повідомлення з Salon CRM')}catch(e){console.error('Telegram:',e.status||e.code||e.name);fail(502,'Telegram не прийняв повідомлення. Перевірте токен, чат і що бот доданий у чат.')}
   return respond(res,200,{ok:true});
  }
  if(method==='PUT'&&p==='/api/roles'){
   const b=await body(req);if(!userFor(req))fail(401,'Потрібно увійти.');
   if(!Core.validRoles(b.roles))fail(422,'Перевірте ролі: назви мають бути різні, а редагування неможливе без перегляду.');
   const roles=b.roles.map(({id,name,perms})=>({id,name:name.trim(),perms}));
   const busy=state.users.filter(u=>u.enabled&&u.role!=='owner'&&!roles.some(r=>r.id===u.role)).map(u=>u.name);
   if(busy.length)return respond(res,409,{error:'Роль не можна видалити, поки вона призначена.',users:busy});
   const items=[...roles.filter(r=>!same(r,state.roles.find(o=>o.id===r.id))).map(r=>({type:'accounts',text:'Збережено права ролі: '+r.name})),...state.roles.filter(o=>!roles.some(r=>r.id===o.id)).map(o=>({type:'accounts',text:'Видалено роль: '+o.name}))];
   if(items.length)commit({...state,roles},who.name,'roles-updated',items);
   return respond(res,200,{ok:true});
  }
  if(method==='POST'&&p==='/api/team/role'){
   const b=await body(req),name=username(b.name),x=state.users.find(u=>u.name===name&&u.role!=='owner'&&u.enabled),r=state.roles.find(v=>v.id===b.role);
   if(!x||!r)fail(404,'Акаунт або роль не знайдено.');
   commit({...state,users:state.users.map(a=>a.name===name?{...a,role:r.id}:a)},who.name,'team-role-changed',[{type:'accounts',text:'Роль акаунта '+name+': '+r.name}]);
   return respond(res,200,{ok:true});
  }
  if(method==='POST'&&p==='/api/team'){
   const b=await body(req),person=await newAccount(b.name,b.password,b.role||'admin'),name=person.name;
   if(!userFor(req))fail(401,'Потрібно увійти.');
   checkFree(name);
   commit({...state,users:[...state.users,person]},who.name,'team-account-created',[{type:'accounts',text:'Створено акаунт: '+name}]);return respond(res,201,{ok:true});
  }
  if(method==='POST'&&p==='/api/team/disable'){
   const b=await body(req), name=username(b.name),x=state.users.find(u=>u.name===name&&u.role!=='owner'&&u.enabled);
   if(!x)fail(404,'Активний акаунт не знайдено.');
   commit({...state,users:state.users.map(a=>a.name===name?{...a,enabled:false}:a)},who.name,'team-account-disabled',[{type:'accounts',text:'Відключено акаунт: '+name}]);
   for(const [key,v] of sessions)if(v.name===name)sessions.delete(key);
   return respond(res,200,{ok:true});
  }
  fail(404,'Не знайдено.');
 }catch(e){if(!e.status)console.error('Request error:',e.code||e.name);if(!res.headersSent)respond(res,e.status||500,{error:e.status?e.message:'Не вдалося виконати операцію. Дані не перезаписано.'});else res.end()}
}
const server=tls?https.createServer({key:fs.readFileSync(process.env.SALON_TLS_KEY),cert:fs.readFileSync(process.env.SALON_TLS_CERT),minVersion:'TLSv1.2'},route):http.createServer(route);
server.requestTimeout=15000;server.headersTimeout=10000;
server.on('error',e=>{console.error('Не вдалося запустити сервер:',e.code);process.exit(1)});
server.listen(port,host,()=>{emit('CRM: '+origin);if(setupCode)emit('Код першого входу: '+setupCode);});

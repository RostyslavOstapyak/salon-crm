'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),https=require('node:https'),crypto=require('node:crypto');
const {promisify}=require('node:util');
const derive=promisify(crypto.scrypt);
const Core=require('../core.js');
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
 diff('clients',(v,x)=>add('clients',v+' клієнта: '+x.name));
 diff('bookings',(v,x,o)=>add('bookings',v+' запис: '+x.date+' '+Core.time(x.start)+', '+([...next.staff,...prev.staff].find(m=>m.id===x.staffId)?.name||'?')+(o&&o.status!==x.status?' ('+Core.statuses[x.status]+')':'')));
 diff('staff',(v,x,o)=>{const plain=({week,overrides,...m})=>m;
  if(!o||!same(plain(o),plain(x)))add('staff',v+' працівника: '+x.name+(o&&o.login!==x.login?' (доступ: '+(x.login||'немає')+')':''));
  if(o&&!same([o.week,o.overrides],[x.week,x.overrides]))add('schedule','Змінено графік: '+x.name)});
 diff('services',(v,x)=>add('services',v+' послугу: '+x.name));
 diff('expenses',(v,x)=>add('expenses',v+' витрату: '+x.category+', '+x.amount+' ('+x.date+')'));
 if(!same(prev.hours,next.hours))add('schedule','Змінено години салону');
 if(!same(prev.shift,next.shift))add('schedule','Змінено стандартну зміну');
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
const cookieName=tls?'__Host-salon':'salon';
function cookie(token,age){return cookieName+'='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(tls?'; Secure':'')}
function tokenFor(req){return (req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1)||''}
function userFor(req){const s=sessions.get(tokenFor(req));return s&&s.until>Date.now()?state.users.find(u=>u.name===s.name&&u.enabled):null}
function session(req,res,u){const old=tokenFor(req);if(old)sessions.delete(old);const key=crypto.randomBytes(32).toString('hex');sessions.set(key,{name:u.name,until:Date.now()+expiry});res.setHeader('Set-Cookie',cookie(key,expiry/1000));return {name:u.name,role:u.role}}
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
// Pay rates and expenses never leave the server for non-owners.
function visible(data,who){
 if(who.role==='owner')return data;
 const {expenses,...rest}=data;return {...rest,staff:data.staff.map(({rate,percent,...m})=>m)};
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
  if(method==='GET'&&p==='/api/session'){const who=userFor(req);return respond(res,200,{setup:!state.users.length,user:who?{name:who.name,role:who.role}:null})}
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
  if(method==='GET'&&p==='/api/data')return respond(res,200,{rev:state.rev,data:visible(state.data,who)});
  if(method==='PUT'&&p==='/api/data'){
   const b=await body(req);
   if(!userFor(req))fail(401,'Потрібно увійти.');
   if(b.rev!==state.rev)fail(409,'Інший працівник уже змінив дані. Оновлено базу; перевірте та збережіть ще раз.');
   if(!b.data||typeof b.data!=='object')fail(422,'Некоректні дані календаря.');
   let next=b.data;
   if(who.role!=='owner'){
    const seen=visible(state.data,who);
    if(!['hours','staff','services','demo','expenses','shift'].every(k=>same(seen[k],b.data[k]))||!['clients','bookings'].every(k=>Array.isArray(b.data[k])&&state.data[k].every(x=>b.data[k].some(y=>x.id===y.id))))fail(403,'Редагувати графік, послуги та видаляти дані може лише власник.');
    // Only clients and bookings are taken from them; the rest, hidden values included, stays as stored.
    next={...state.data,clients:b.data.clients,bookings:b.data.bookings};
   }
   checkCalendar(next,state.data);
   if(same(state.data,next))return respond(res,200,{rev:state.rev});
   commit({...state,rev:state.rev+1,data:next},who.name,'calendar-update',changes(state.data,next));
   return respond(res,200,{rev:state.rev});
  }
  if(who.role!=='owner')fail(403,'Доступно лише власнику.');
  if(method==='GET'&&p==='/api/audit')return respond(res,200,{audit:[...state.audit].reverse()});
  if(method==='GET'&&p==='/api/team')return respond(res,200,{users:state.users.map(({name,role,enabled})=>({name,role,enabled}))});
  if(method==='POST'&&p==='/api/team'){
   const b=await body(req),name=username(b.name);
   if(!checkName(name)||!longEnough(b.password))fail(422,'Логін: 3–32 латинські символи; пароль: не менше 12 символів.');
   const person=await account(name,b.password,'reception');
   if(!userFor(req))fail(401,'Потрібно увійти.');
   if(state.users.some(x=>x.name===name))fail(409,'Цей логін уже існує.');
   if(state.users.length>=35)fail(422,'До 35 акаунтів на один салон.');
   commit({...state,users:[...state.users,person]},who.name,'team-account-created',[{type:'accounts',text:'Створено акаунт: '+name}]);return respond(res,201,{ok:true});
  }
  if(method==='POST'&&p==='/api/team/disable'){
   const b=await body(req), name=username(b.name),x=state.users.find(u=>u.name===name&&u.role==='reception'&&u.enabled);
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

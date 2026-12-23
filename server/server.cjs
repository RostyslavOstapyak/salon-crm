'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),https=require('node:https'),crypto=require('node:crypto');
const {promisify}=require('node:util');
const derive=promisify(crypto.scrypt);
const Core=require('../core.js'),Telegram=require('./telegram.cjs'),Online=require('./online.cjs'),Monitor=require('./monitor.cjs');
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
state.telegram.events.request??=true;
state.telemetry??=Monitor.defaults();
state.telemetry.actions??=true;
Core.tidy(state.data);
for(const u of state.users)if(u.role==='reception')u.role='admin';
for(const r of state.roles){r.perms.mailing??=false;r.perms.tagView??=r.id==='admin';r.perms.certView??=r.id==='admin';r.perms.certEdit??=r.id==='admin';r.perms.fieldEdit??=r.id==='admin';r.perms.supplyView??=r.id==='admin'||r.id==='master';r.perms.supplyEdit??=r.perms.supplyView&&(r.id==='admin'||r.id==='master')}
if(!Core.validRoles(state.roles))throw Error('База пошкоджена. Не перезаписую; відновіть з копії.');
if(!fs.existsSync(file))atomic(file,JSON.stringify(state));
let setupCode=!state.users.length?(fs.existsSync(setupFile)?fs.readFileSync(setupFile,'utf8').trim():crypto.randomBytes(18).toString('hex')):'';
if(setupCode&&!fs.existsSync(setupFile))atomic(setupFile,setupCode+'\n');
if(!setupCode&&fs.existsSync(setupFile))fs.unlinkSync(setupFile);
// Journal lines name the record only: no phones, notes or passwords.
function changes(prev,next){
 const out=[],add=(type,text,important)=>out.push({type,text,...(important?{important:true}:{})});
 const diff=(key,fn)=>{const old=new Map((prev[key]||[]).map(x=>[x.id,x]));
  for(const x of next[key]||[]){const o=old.get(x.id);old.delete(x.id);if(!o)fn('Додано',x);else if(!same(o,x))fn('Змінено',x,o)}
  for(const x of old.values())fn('Видалено',x)};
 const named=(key,id)=>[...next[key],...prev[key]].find(m=>m.id===id)?.name;
 const when=a=>a.date.slice(8)+'.'+a.date.slice(5,7)+' о '+Core.time(a.start),master=a=>'майстер '+(named('staff',a.staffId)||'?');
 diff('clients',(v,x)=>add('clients',v+' клієнта: '+(x.name||'без імені'),v==='Видалено'));
 diff('bookings',(v,x,o)=>{
  const who=named('clients',x.clientId)||'без імені';
  if(o&&['date','start','staffId'].some(k=>o[k]!==x[k]))return add('bookings','Перенесено запис: '+who+', з '+when(o)+' ('+master(o)+') на '+when(x)+', '+master(x));
  // Staff cannot delete a booking: for them cancelling is the removal.
  if(o&&o.status!=='cancelled'&&x.status==='cancelled')return add('bookings','Скасовано запис: '+who+', '+when(x)+', '+master(x),true);
  add('bookings',v+' запис: '+who+', '+when(x)+', '+master(x)+(o&&o.status!==x.status?' ('+Core.statuses[x.status]+')':''),v==='Видалено');
 });
 diff('staff',(v,x,o)=>{const plain=({week,weekHistory,overrides,reasons,...m})=>m;
  if(!o||!same(plain(o),plain(x)))add('staff',(x.left&&!o?.left?'Звільнено':v)+' працівника: '+x.name+(o&&o.login!==x.login?' (доступ: '+(x.login||'немає')+')':''));
  if(o&&!same([o.week,o.overrides,o.reasons],[x.week,x.overrides,x.reasons]))add('schedule','Змінено графік: '+x.name,true)});
 diff('mailings',(v,x)=>add('mailings',v+' розсилку: '+x.name));
 diff('certificates',(v,x,o)=>add('certificates',v+' сертифікат: '+x.code+(x.uses?.length>(o?.uses?.length||0)?' (списання)':'')+(x.paid&&!o?.paid?' (оплачено)':'')+(x.cancelled&&!o?.cancelled?' (скасовано'+(x.cancelled.refund?', гроші повернуто':'')+')':''),v==='Видалено'||Boolean(x.cancelled&&!o?.cancelled)));
 diff('tasks',(v,x)=>add('bookings',v+' справу'));
 diff('services',(v,x)=>add('services',v+' послугу: '+x.name));
 diff('supplies',(v,x,o)=>add('supplies',v+' витратник: '+x.name+(x.buy&&!o?.buy?' (треба купити)':''),v==='Видалено'));
 if(prev.supplyTracking!==next.supplyTracking||prev.supplyThreshold!==next.supplyThreshold)add('supplies','Змінено налаштування витратників');
 diff('expenses',(v,x)=>add('expenses',v+' витрату: '+x.category+', '+x.amount+' ('+x.date+')'));
 if(!same(prev.payouts,next.payouts))add('expenses','Змінено позначки «Віддано» за зарплату');
 if(!same(prev.hours,next.hours))add('schedule','Змінено години салону',true);
 if(!same(prev.shift,next.shift))add('schedule','Змінено стандартну зміну',true);
 if(!same([prev.clientTags,prev.clientFields],[next.clientTags,next.clientFields]))add('clients','Змінено теги та поля клієнтів');
 if(!same([prev.staffFields,prev.serviceFields],[next.staffFields,next.serviceFields]))add('staff','Змінено поля карток співробітників і послуг');
 if(prev.noShowLimit!==next.noShowLimit)add('clients','Змінено поріг неявок');
 if(!same(prev.cardFields,next.cardFields))add('bookings','Змінено вміст картки запису в календарі');
 if(!same(prev.online,next.online))add('bookings','Змінено налаштування онлайн-запису',true);
 return out;
}
// Дії клієнтів з сайту не витісняють знімки й журнал команди: свій ліміт і там, і там.
const guest='Онлайн';let guestBackupAt=0;
const keepAudit=list=>{let extra=list.filter(a=>a.by===guest).length-200,team=list.filter(a=>a.by!==guest).length-800;return list.filter(a=>a.by===guest?extra--<=0:team--<=0)};
function backup(prefix,keep){
 const stamp=new Date().toISOString().replace(/[:.]/g,'-');
 atomic(path.join(backupDir,prefix+'-'+stamp+'-'+crypto.randomBytes(4).toString('hex')+'.json'),JSON.stringify(state));
 return ()=>{try{const mine=new RegExp('^'+prefix+'-[\\dTA-Z-]+-[\\da-f]{8}\\.json$'),files=fs.readdirSync(backupDir).filter(x=>mine.test(x)).sort().reverse();for(const name of files.slice(keep))fs.unlinkSync(path.join(backupDir,name))}catch(e){console.error('Backup retention:',e.code)}};
}
function commit(n,by,event,items=[]){
 const who=[...n.data.staff,...state.data.staff].find(m=>m.login===by)?.name||(n.users.find(u=>u.name===by)?.role==='owner'?'Власник':by);
 const entry={at:new Date().toISOString(),by,who,event};
 // Important lines go first, so the cut below never drops them.
 items=[...items].sort((a,b)=>Boolean(b.important)-Boolean(a.important));
 // Without a configured chat nothing piles up in the queue.
 if(!alertsOn())n.alertedAt=entry.at;
 if(items.length)entry.items=items.slice(0,20);
 if(items.length>20)entry.more=items.length-20;
 n.audit=keepAudit([...state.audit,entry]);
 // Save the last good copy before replacing the only working state.
 let prune=()=>{};
 if(by!==guest)prune=backup('snapshot',40);else if(Date.now()-guestBackupAt>=3600000){prune=backup('online',24);guestBackupAt=Date.now()}
 const text=JSON.stringify(n);atomic(file,text);state=n;size=Buffer.byteLength(text);queueAlert();
 prune();
}
let size=fs.statSync(file).size;
const stats=()=>({size,clients:state.data.clients.length,bookings:state.data.bookings.length,avgMs:Monitor.average(),samples:Monitor.samples()});
// Alert times are saved without a snapshot: the salon data does not change.
function checkHealth(){
 const c=state.telemetry,token=state.telegram.token,now=Date.now(),s=stats();
 if(!token||!c.chat)return;
 const kinds=Monitor.due(c,s,now);if(!kinds.length)return;
 for(const k of kinds){
  c.alerts[k]=now;
  // A failed send is retried in an hour.
  Telegram.send(token,c.chat,Monitor.text(k,c,s)).catch(e=>{console.error('Telegram:',e.status||e.code||e.name);state.telemetry.alerts[k]=now-23*3600000});
 }
 try{atomic(file,JSON.stringify(state))}catch(e){console.error('Telemetry:',e.code)}
}
// What the owner should notice: important changes by others, and any change of rights.
function important(since){
 const owner=state.users.find(u=>u.role==='owner')?.name;
 return state.audit.filter(a=>a.at>since).flatMap(a=>(a.items||[]).filter(i=>i.important&&(a.by!==owner||i.type==='accounts')).map(i=>({at:a.at,who:a.who||a.by,text:i.text})));
}
// Alerts are collected for a few minutes and sent as one message.
const alertDelay=Number(process.env.SALON_ALERT_DELAY)||300000;
let alertTimer;
function alertsOn(){return Boolean(state.telegram.token&&state.telemetry.chat&&state.telemetry.actions)}
const pending=()=>important([state.alertedAt||'',new Date(Date.now()-86400000).toISOString()].sort()[1]);
function queueAlert(){if(!alertTimer&&alertsOn()&&pending().length){alertTimer=setTimeout(sendAlerts,alertDelay);alertTimer.unref()}}
async function sendAlerts(){
 alertTimer=null;if(!alertsOn())return;const list=pending();if(!list.length)return;
 try{await Telegram.send(state.telegram.token,state.telemetry.chat,Monitor.actionText(list));state.alertedAt=list.at(-1).at;atomic(file,JSON.stringify(state))}
 catch(e){console.error('Telegram:',e.status||e.code||e.name)}
 queueAlert();
}
queueAlert();
// Sessions live on disk by token hash only, so they survive a restart.
const sessions=new Map(), failures=new Map(), expiry=8*3600000, longExpiry=30*86400000;
const sessionFile=path.join(directory,'sessions.json'),digest=t=>crypto.createHash('sha256').update(t).digest('hex');
try{for(const [k,v] of Object.entries(json(sessionFile)))if(v.until>Date.now()&&state.users.some(u=>u.name===v.name&&u.enabled))sessions.set(k,v)}catch(e){if(e.code!=='ENOENT')console.error('Sessions:',e.code||e.name)}
const saveSessions=()=>atomic(sessionFile,JSON.stringify(Object.fromEntries(sessions)));
function dropSessions(name){let n=0;for(const [k,v] of sessions)if(v.name===name){sessions.delete(k);n++}if(n)saveSessions()}
const prune=setInterval(()=>{const now=Date.now();for(const [k,v] of sessions)if(v.until<=now)sessions.delete(k);for(const [k,v] of failures)if(v.until<=now)failures.delete(k);for(const [k,v] of undos)if(v.until<=now)undos.delete(k)},90000);prune.unref();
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
const sessionFor=req=>sessions.get(digest(tokenFor(req)));
function userFor(req){const s=sessionFor(req);return s&&s.until>Date.now()?state.users.find(u=>u.name===s.name&&u.enabled):null}
function session(req,res,u,remember=false){const age=remember?longExpiry:expiry,key=crypto.randomBytes(32).toString('hex');sessions.delete(digest(tokenFor(req)));sessions.set(digest(key),{name:u.name,until:Date.now()+age,remember});saveSessions();res.setHeader('Set-Cookie',cookie(key,age/1000));return publicUser(u)}
// A remembered device stays signed in while it is used; written at most once a day.
function renew(req,res){const s=sessionFor(req);if(!s?.remember||s.until-Date.now()>longExpiry-86400000)return;s.until=Date.now()+longExpiry;saveSessions();res.setHeader('Set-Cookie',cookie(tokenFor(req),longExpiry/1000))}
const permsOf=who=>who.role==='owner'?Object.fromEntries(Core.permKeys.map(k=>[k,k!=='bookOwn'])):state.roles.find(r=>r.id===who.role)?.perms||{};
const cardOf=(data,who)=>data.staff.find(m=>m.login===who.name)?.id||'';
const publicUser=who=>({name:who.name,role:who.role,perms:permsOf(who),card:cardOf(state.data,who),...(who.role==='owner'?{devContact:process.env.SALON_DEV_CONTACT||''}:{})});
function fail(status,message){const e=Error(message);e.status=status;throw e}
function respond(res,status,body){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(body))}
const config=new URL(origin);
const allowedHost=new Set([config.host.toLowerCase()]);
if(local&&!tls&&host==='127.0.0.1')allowedHost.add('localhost:'+port);
const asset=(name,type,base=web)=>[path.join(base,name),type+'; charset=utf-8'];
const staticFiles={'/':asset('index.html','text/html'),'/styles.css':asset('styles.css','text/css'),'/theme.js':asset('theme.js','text/javascript'),'/core.js':asset('core.js','text/javascript'),'/server-ui.js':asset('server-ui.js','text/javascript',root)};
// The interface scripts are exactly those index.html lists.
for(const [,name] of fs.readFileSync(path.join(web,'index.html'),'utf8').matchAll(/src="(app\/[\w\/-]+\.js)"/g))staticFiles['/'+name]=asset(name,'text/javascript');
// Installable app: only the server version gets the manifest and the service worker.
// Сторінка клієнта окремо: її немає в кеші застосунку команди.
const publicFiles={'/book':asset('book.html','text/html',root),'/book.js':asset('book.js','text/javascript',root),'/book.css':asset('book.css','text/css',root)};
staticFiles['/manifest.webmanifest']=asset('manifest.webmanifest','application/manifest+json',root);
for(const n of [180,192,512])staticFiles['/icon-'+n+'.png']=[path.join(root,'icon-'+n+'.png'),'image/png'];
function staticBody(p){
 const v=fs.readFileSync(staticFiles[p][0]);if(p!=='/')return v;
 return v.toString('utf8').replaceAll('<script defer src="app/','<script type="text/plain" data-src="app/').replace('src="core.js"></script>','src="core.js"></script><script defer src="server-ui.js"></script>').replace('</head>','<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon-180.png"><meta name="theme-color" content="#f3f4ef"></head>');
}
// The cache version follows the file contents, so an update never leaves an old interface behind.
function serviceWorker(){
 const names=Object.keys(staticFiles),hash=crypto.createHash('sha256'),source=fs.readFileSync(path.join(root,'sw.js'),'utf8');
 for(const n of names)hash.update(n).update(staticBody(n));
 return source.replace('__VERSION__',hash.update(source).digest('hex').slice(0,16)).replace('__FILES__',JSON.stringify(names));
}
function verifyOrigin(req){
 const matching=req.headers.origin===origin||(local&&!tls&&host==='127.0.0.1'&&req.headers.origin==='http://localhost:'+port);
 if(!matching||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))fail(403,'Запит не з цього сайту.');
}
// The whole database arrives in one request, so only a data save gets the large limit.
async function body(req,limit=1e6){
 // Response time is measured from here, without the upload itself.
 const done=()=>{req.readAt=performance.now()};
 if(Number(req.headers['content-length']||0)>limit)fail(413,'Занадто великий запит.');
 const chunks=[];let total=0;for await(const chunk of req){total+=chunk.length;if(total>limit)fail(413,'Занадто великий запит.');chunks.push(chunk)}
 done();
 let b;try{b=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{fail(400,'Некоректні дані.')}
 if(!b||typeof b!=='object'||Array.isArray(b))fail(400,'Некоректні дані.');return b;
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// «Справи» — для тих, хто створює записи всім; майстер їх не бачить.
const seesTasks=p=>Boolean(p.bookEdit&&!p.bookOwn);
// What a role may not see never leaves the server. The result stays a valid database.
// The mask depends on the stored order only, so it stays the same while the visible set changes.
const masked=(c,i)=>({id:c.id,name:c.name,phone:'000'+String(i).padStart(7,'0')});
function visible(data,who){
 if(who.role==='owner')return data;
 const p=permsOf(who),mine=cardOf(data,who);
 const bookings=p.economy||p.bookView&&!p.bookOwn?data.bookings:p.bookView?data.bookings.filter(a=>a.staffId===mine):[];
 const everyone=p.economy||p.fieldEdit||p.teamView||p.serviceEdit||p.bookView&&!p.bookOwn;
 // Contacts are for those who see the team; everyone keeps their own.
 const staff=(everyone?data.staff:data.staff.filter(m=>m.id===mine)).map(m=>{const v={...m};if(!p.economy){delete v.rate;delete v.percent;delete v.payHistory}if(!p.teamView&&m.id!==mine){delete v.phone;delete v.telegram;delete v.tgChat;delete v.birthday}if(!p.teamView&&!p.fieldEdit&&m.id!==mine)delete v.fields;return v});
 const ids=new Set(staff.map(m=>m.id)),used=new Set([...bookings,...(seesTasks(p)&&data.tasks||[])].map(a=>a.clientId));
 // Without client access only the names behind visible bookings are sent; phones are masked.
 const clients=p.clientView?data.clients:data.clients.map(masked).filter(c=>used.has(c.id));
 const {expenses,payouts,...rest}=data;
 if(!p.clientView){delete rest.clientTags;delete rest.clientFields}
 if(!p.mailing)delete rest.mailings;
 if(!p.tagView)delete rest.clientTags;
 if(!seesTasks(p))delete rest.tasks;
 else if(!p.clientView&&rest.tasks)rest.tasks=rest.tasks.map(x=>x.kind==='request'?{...x,phone:'—'}:x);
 // The economy screen counts certificate payments: without the certificate right, codes and names are masked.
 if(!p.certView){if(p.economy&&rest.certificates)rest.certificates=rest.certificates.map(({name,note,service,...c},i)=>({...c,code:'HID-'+i.toString(36).toUpperCase().padStart(4,'0'),...(c.kind==='service'?{service:'—'}:{})}));else delete rest.certificates}
 if(!p.supplyView)delete rest.supplies;
 // Without the whole calendar a role cannot count visits itself.
 else if(data.supplyTracking&&!(p.economy||p.bookView&&!p.bookOwn))rest.supplyUsed=Object.fromEntries((data.supplies||[]).map(x=>[x.id,{since:x.since,base:x.base||0,used:Core.supplyUsed(data,x),today:Core.supplyVisits(data,x.id,Core.dateKey(),Core.dateKey())}]));
 return {...rest,staff,clients:p.tagView?clients:clients.map(({tags,...c})=>c),bookings,services:data.services.map(x=>({...x,staffIds:x.staffIds.filter(i=>ids.has(i))})),...(p.economy&&expenses?{expenses}:{}),...(p.economy&&payouts?{payouts}:{})};
}
// A non-owner's save is applied change by change on top of the stored data, so hidden records and values survive.
// «Відмінити»: хто щойно змінив запис, може повернути його рівно в попередній вигляд, доки ніхто інший його не чіпав.
const undos=new Map();
const undoOf=(name,current,sent)=>{const g=undos.get(name+'|'+sent.id);return g&&g.until>Date.now()&&same(current,g.after)&&same(sent,g.before)?g:null};
function merge(data,who,sent){
 // New card field definitions are applied first: values of removed fields go from every record, seen or not.
 if(!same([data.staffFields,data.serviceFields],[sent.staffFields,sent.serviceFields])){if(!permsOf(who).fieldEdit)fail(403,'Ваша роль не дозволяє цю зміну.');data=Core.pruneFields({...data,staffFields:sent.staffFields,serviceFields:sent.serviceFields})}
 const p=permsOf(who),seen=visible(data,who),mine=cardOf(data,who),deny=()=>fail(403,'Ваша роль не дозволяє цю зміну.');
 if(!['hours','hoursHistory','shift','demo','version','clientTags','clientFields','cardFields','noShowLimit','certMonths','certDesign','recurring','supplyTracking','supplyThreshold','online'].every(k=>same(seen[k],sent[k])))deny();
 const apply=(key,change,unchanged=()=>false,removable=false)=>{
  const list=sent[key];if(!Array.isArray(list)||!list.every(x=>x&&typeof x==='object'))deny();
  const view=new Map(seen[key].map(x=>[x.id,x])),next=new Map(data[key].map(x=>[x.id,x])),got=new Set(list.map(x=>x.id));
  if(got.size!==list.length||!removable&&!seen[key].every(x=>got.has(x.id)))deny();
  for(const x of seen[key])if(!got.has(x.id))next.delete(x.id);
  for(const x of list){const v=view.get(x.id);if(v&&same(v,x)||!v&&unchanged(x))continue;if(!v&&next.has(x.id))deny();next.set(x.id,change(x,v,next.get(x.id)))}
  return [...next.values()];
 };
 // A browser may still hold a masked client whose booking has just moved to another one.
 const stale=x=>!p.clientView&&data.clients.some((c,i)=>same(masked(c,i),x));
 // Archiving and restoring are the owner's: the flag must stay as stored.
 // Without the tag right the browser never gets tags: it may not send any, and the stored ones stay.
 const clients=apply('clients',(x,v,old)=>{if(!p.clientEdit||x.archived!==old?.archived||!p.tagView&&x.tags!==undefined)deny();return !p.tagView&&old?.tags?{...x,tags:old.tags}:x},stale);
 const bookings=apply('bookings',(x,v)=>{
  if(v&&undoOf(who.name,v,x))return x;
  if(p.bookOwn&&(!mine||x.staffId!==mine||v&&v.staffId!==mine))deny();
  const cancel=x.status==='cancelled'&&v?.status!=='cancelled';
  if(cancel&&!p.bookCancel)deny();
  const mark=p.bookOwn&&v&&['done','noshow'].includes(x.status)&&Core.active(v)&&same({...v,status:x.status},x);
  if(!(cancel&&v&&same({...v,status:x.status},x))&&!mark&&!p.bookEdit)deny();
  // Price, name and length feed revenue and pay: they come from the booking or the service, never from the browser.
  const kept=v&&v.serviceId===x.serviceId,from=kept?v:data.services.find(y=>y.id===x.serviceId);
  if(!from||x.price!==from.price||x.duration!==from.duration||x.serviceName!==(kept?from.serviceName:from.name))deny();
  if(!p.certEdit&&(x.certSum!==v?.certSum||x.pay==='cert'&&v?.pay!=='cert'))deny();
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
 },undefined,p.serviceEdit);
 const next={...data,clients,bookings,staff,services};
 if(!same(seen.expenses,sent.expenses)){if(!p.economy)deny();next.expenses=sent.expenses}
 if(!same(seen.tasks,sent.tasks)){
  if(!seesTasks(p))deny();next.tasks=sent.tasks;
  // Без доступу до клієнтів телефон заявки не видно: лишається збережений, нових заявок браузер не створює.
  if(!p.clientView&&Array.isArray(sent.tasks))next.tasks=sent.tasks.map(x=>x?.kind!=='request'?x:{...x,phone:(data.tasks||[]).find(y=>y.id===x.id&&y.kind==='request')?.phone??deny()});
 }
 if(!same(seen.mailings,sent.mailings)){if(!p.mailing)deny();next.mailings=sent.mailings}
 if(!same(seen.certificates,sent.certificates)){
  if(!p.certEdit||!Array.isArray(sent.certificates))deny();
  for(const c of data.certificates||[])if(Core.certUsed(c)){const x=sent.certificates.find(y=>y?.id===c.id);if(!x||x.cancelled&&!c.cancelled)deny()}
  next.certificates=sent.certificates;
 }
 if((!same(data.certificates,next.certificates)||!same(data.bookings,next.bookings))&&Core.valid(next)&&!Core.certMatch(next))fail(422,'Списання сертифіката не збігається із записом.');
 if(!same(seen.supplies,sent.supplies)){if(!p.supplyEdit)deny();next.supplies=sent.supplies}
 if(!same(seen.payouts,sent.payouts)){if(!p.economy)deny();next.payouts=sent.payouts}
 return next;
}
function checkCalendar(next,prev,by,restore){
 if(!Core.valid(next))fail(422,'Некоректні дані календаря.');
 const current=new Map(prev.bookings.map(x=>[x.id,x]));
 // Лише в новій серії записи після першого можуть лягти на зайнятий час: вони видні як неузгоджені.
 const had=new Set(prev.bookings.map(x=>x.series)),series=new Map(),loose=new Set();
 for(const a of next.bookings)if(a.series&&!had.has(a.series)&&!current.has(a.id))series.set(a.series,[...series.get(a.series)||[],a]);
 if(!restore&&prev.recurring)for(const list of series.values()){
  if(list.length>Core.seriesMax)fail(422,'У серії забагато записів.');
  for(const a of list.sort((x,y)=>x.date.localeCompare(y.date)).slice(1))loose.add(a.id);
 }
 for(const a of next.bookings){
  const old=current.get(a.id);
  if(!Core.occupies(a))continue;
  const changed=!old||!Core.occupies(old)||['date','staffId','start','duration','serviceId'].some(k=>old[k]!==a[k]);
  if(changed){
   // Відновлення копії та відмінена дія повертають накладання, яке вже було.
   const msg=loose.has(a.id)||restore&&a.series||old&&undoOf(by,old,a)?.bad?'':Core.slotProblem(next,a);if(msg)fail(422,msg);
   if((!old||old.staffId!==a.staffId||old.serviceId!==a.serviceId)&&!next.services.find(x=>x.id===a.serviceId).staffIds.includes(a.staffId))fail(422,'Майстер не виконує цю послугу.');
  }
 }
}
async function route(req,res){
 const started=performance.now();
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
 if(tls)res.setHeader('Strict-Transport-Security','max-age=31536000');
 try{
  if(!allowedHost.has(String(req.headers.host||'').toLowerCase()))fail(421,'Адреса сервера не збігається.');
  const u=new URL(req.url,origin),p=u.pathname,method=req.method;
  if(method==='GET'&&Object.hasOwn(staticFiles,p)){const v=staticBody(p);res.writeHead(200,{'Content-Type':staticFiles[p][1]});return res.end(v)}
  if(method==='GET'&&Object.hasOwn(publicFiles,p)){res.writeHead(200,{'Content-Type':publicFiles[p][1]});return res.end(fs.readFileSync(publicFiles[p][0]))}
  if(method==='GET'&&p==='/sw.js'){const v=serviceWorker();res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});return res.end(v)}
  if(p==='/api/data')res.on('finish',()=>{if(res.statusCode===200)Monitor.sample(performance.now()-(req.readAt||started));checkHealth()});
  if(method==='GET'&&p==='/api/session'){const who=userFor(req);if(who)renew(req,res);return respond(res,200,{setup:!state.users.length,user:who?publicUser(who):null})}
  if(!p.startsWith('/api/'))fail(404,'Не знайдено.');
  const mut=method==='POST'||method==='PUT';
  if(mut)verifyOrigin(req);
  const ip=req.socket.remoteAddress;
  // 5 misses for one login, or 30 from one address, pause for 10 minutes. Counted before hashing, so parallel guesses cannot slip through.
  const attempt=name=>{
   const now=Date.now(),pair=ip+'|'+name.slice(0,32),live=k=>{const x=failures.get(k);return x&&x.until>now?x:null};
   const one=live(pair),all=live(ip);
   if(one?.n>=5||all?.n>=30)fail(429,'Забагато спроб. Зачекайте 10 хвилин.');
   failures.set(pair,{n:(one?.n||0)+1,until:now+600000});failures.set(ip,{n:(all?.n||0)+1,until:all?.until||now+600000});
   return ()=>{failures.delete(pair);const x=failures.get(ip);if(x)x.n--};
  };
  if(method==='GET'&&p==='/api/book'){Online.read(ip);return respond(res,200,Online.catalog(state.data))}
  if(method==='GET'&&p==='/api/book/slots'){Online.read(ip);return respond(res,200,Online.slots(state.data,u.searchParams.get('service'),u.searchParams.get('staff'),u.searchParams.get('date')))}
  if(method==='POST'&&p==='/api/book'){
   Online.attempt(ip);
   const b=await body(req,16384),sent=Online.allowSend(ip),r=Online.submit(state.data,b);
   sent();
   if(r.data){const before=state.data;commit({...state,rev:state.rev+1,data:r.data},guest,'online-booking',[{type:'bookings',text:r.note}]);Telegram.notify(state.telegram,before,r.data)}
   return respond(res,200,{ok:true,kind:r.kind,master:r.master});
  }
  if(method==='POST'&&(p==='/api/login'||p==='/api/setup')){
   const b=await body(req,16384);const name=username(b.name),passed=attempt(name);
   if(p==='/api/setup'){
    if(state.users.length)fail(409,'Власник уже налаштований.');
    if(!setupCode||typeof b.code!=='string'||!/^[a-f0-9]{36}$/.test(b.code)||b.code.length!==setupCode.length||!crypto.timingSafeEqual(Buffer.from(b.code,'utf8'),Buffer.from(setupCode,'utf8'))){fail(403,'Неправильний код налаштування.')}
    if(!checkName(name)||!longEnough(b.password))fail(422,'Логін: 3–32 латинські символи; пароль: не менше 12 символів.');
    const owner=await account(name,b.password,'owner');
    if(state.users.length)fail(409,'Власник уже налаштований.');
    commit({...state,users:[owner]},name,'owner-created');
    setupCode='';try{fs.unlinkSync(setupFile)}catch{}
    passed();return respond(res,201,session(req,res,owner));
   }
   const x=state.users.find(v=>v.name===name&&v.enabled);
   if(typeof b.password!=='string'||b.password.length>160)fail(401,'Невірний логін або пароль.');
   const h=await derive(b.password,x?.salt||'fixed-unmatched-salon-login',64);
   if(!x||!crypto.timingSafeEqual(h,Buffer.from(x.hash,'hex'))||!state.users.find(u=>u.name===x.name&&u.enabled&&u.hash===x.hash))fail(401,'Невірний логін або пароль.');
   passed();return respond(res,200,session(req,res,x,b.remember===true));
  }
  const who=userFor(req);if(!who)fail(401,'Потрібно увійти.');
  renew(req,res);
  if(method==='POST'&&p==='/api/logout-all'){dropSessions(who.name);res.setHeader('Set-Cookie',cookie('',0));return respond(res,200,{ok:true})}
  if(method==='POST'&&p==='/api/logout'){sessions.delete(digest(tokenFor(req)));saveSessions();res.setHeader('Set-Cookie',cookie('',0));return respond(res,200,{ok:true})}
  if(method==='POST'&&p==='/api/password'){
   const b=await body(req),passed=attempt(who.name);
   if(typeof b.current!=='string'||b.current.length>160||!crypto.timingSafeEqual(await derive(b.current,who.salt,64),Buffer.from(who.hash,'hex')))fail(403,'Поточний пароль неправильний.');
   passed();
   if(!longEnough(b.password))fail(422,'Новий пароль: від 12 до 160 символів.');
   if(b.password===b.current)fail(422,'Новий пароль має відрізнятися від поточного.');
   const {salt,hash}=await account(who.name,b.password,who.role);
   // The account may have been disabled or changed while the hash was computed.
   if(userFor(req)?.hash!==who.hash)fail(401,'Потрібно увійти.');
   const remember=sessionFor(req)?.remember;dropSessions(who.name);
   commit({...state,users:state.users.map(x=>x.name===who.name?{...x,salt,hash}:x)},who.name,'password-changed');
   session(req,res,who,remember);return respond(res,200,{ok:true});
  }
  if(method==='GET'&&p==='/api/data')return respond(res,200,{rev:state.rev,data:visible(state.data,who),user:publicUser(who),...(who.role==='owner'?{unread:important(state.auditSeen||'').length}:{})});
  // Own pay only: the card comes from the session, never from the request.
  if(method==='GET'&&p==='/api/pay'){
   const month=u.searchParams.get('month'),mine=cardOf(state.data,who);
   if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))fail(422,'Некоректний місяць.');
   if(!mine)fail(404,'До акаунта не прив’язана картка працівника.');
   return respond(res,200,{pay:Core.econ(state.data,month).staff.find(x=>x.id===mine)||null});
  }
  // The CSV is built from the stored data, so it needs the economy right itself.
  if(method==='GET'&&p==='/api/report'){
   if(!permsOf(who).economy)fail(403,'Ваша роль не бачить економіку.');
   const from=u.searchParams.get('from'),to=u.searchParams.get('to');
   if(!Core.dateOK(from)||!Core.dateOK(to)||from>to)fail(422,'Некоректний період.');
   return respond(res,200,{csv:Core.reportCSV(Core.report(state.data,from,to))});
  }
  if(method==='PUT'&&p==='/api/data'){
   const b=await body(req,64e6);
   let person;
   if(b.account!==undefined){
    if(who.role!=='owner')fail(403,'Доступно лише власнику.');
    person=await newAccount(b.account?.name,b.account?.password,b.account?.role);
   }
   if(b.import!==undefined&&who.role!=='owner')fail(403,'Імпорт доступний лише власнику.');
   if(!userFor(req))fail(401,'Потрібно увійти.');
   if(b.rev!==state.rev)fail(409,'Інший працівник уже змінив дані. Оновлено базу; перевірте та збережіть ще раз.');
   if(!b.data||typeof b.data!=='object')fail(422,'Некоректні дані календаря.');
   let next=b.data;
   if(who.role!=='owner')next=merge(state.data,who,b.data);
   checkCalendar(next,state.data,who.name,b.restore===true&&who.role==='owner');
   // Відновлення копії власником не чіпає старі імена; усе інше нове чи змінене перевіряється.
   if(!(b.restore===true&&who.role==='owner')){const was=new Map(state.data.clients.map(c=>[c.id,c.name]));for(const c of next.clients){const p=c.name!==was.get(c.id)&&Core.nameProblem(c.name);if(p)fail(400,p)}}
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
   closed.forEach(dropSessions);
   commit({...state,rev:state.rev+1,data:next,users},who.name,'calendar-update',items);
   const stored=new Map(before.bookings.map(a=>[a.id,a]));
   for(const a of next.bookings){const o=stored.get(a.id);if(!o||same(o,a))continue;const key=who.name+'|'+a.id;if(undoOf(who.name,o,a))undos.delete(key);else undos.set(key,{before:o,after:a,until:Date.now()+60000,bad:Boolean(Core.slotProblem(before,o))})}
   Telegram.notify(state.telegram,before,next);
   return respond(res,200,{rev:state.rev});
  }
  if(who.role!=='owner')fail(403,'Доступно лише власнику.');
  if(method==='GET'&&p==='/api/audit'){
   const seen=state.auditSeen||'',audit=[...state.audit].reverse();
   // Opening the journal marks it read; the salon data does not change, so no snapshot.
   state.auditSeen=new Date().toISOString();atomic(file,JSON.stringify(state));
   return respond(res,200,{audit,seen});
  }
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
  if(p==='/api/monitor'&&(method==='GET'||method==='PUT')){
   if(method==='PUT'){
    const cfg=Monitor.merge(state.telemetry,await body(req));if(!cfg)fail(422,'Перевірте пороги та ідентифікатор чату.');
    commit({...state,telemetry:cfg},who.name,'monitor-updated',[{type:'accounts',text:'Змінено налаштування стеження за сервером'}]);
    checkHealth();
   }
   const {chat,limitMB,limitMs,actions}=state.telemetry,s=stats();
   return respond(res,200,{...s,chat,limitMB,limitMs,actions,over:Monitor.over(state.telemetry,s),hasToken:Boolean(state.telegram.token)});
  }
  if(method==='POST'&&(p==='/api/team/password'||p==='/api/team/logout')){
   const b=await body(req),name=username(b.name),find=()=>state.users.find(u=>u.name===name&&u.role!=='owner'&&u.enabled);
   if(!find())fail(404,'Активний акаунт не знайдено.');
   let change={},event='team-sessions-closed',text='Закрито всі входи акаунта: '+name;
   if(p==='/api/team/password'){
    if(!longEnough(b.password))fail(422,'Новий пароль: від 12 до 160 символів.');
    const {salt,hash}=await account(name,b.password,find().role);change={salt,hash};
    if(!userFor(req))fail(401,'Потрібно увійти.');if(!find())fail(404,'Активний акаунт не знайдено.');
    event='team-password-reset';text='Призначено новий пароль акаунту: '+name;
   }
   dropSessions(name);
   commit({...state,users:state.users.map(a=>a.name===name?{...a,...change}:a)},who.name,event,[{type:'accounts',text}]);
   return respond(res,200,{ok:true});
  }
  if(method==='PUT'&&p==='/api/roles'){
   const b=await body(req);if(!userFor(req))fail(401,'Потрібно увійти.');
   if(!Core.validRoles(b.roles))fail(422,'Перевірте ролі: назви мають бути різні, а редагування неможливе без перегляду.');
   const roles=b.roles.map(({id,name,perms})=>({id,name:name.trim(),perms}));
   const busy=state.users.filter(u=>u.enabled&&u.role!=='owner'&&!roles.some(r=>r.id===u.role)).map(u=>u.name);
   if(busy.length)return respond(res,409,{error:'Роль не можна видалити, поки вона призначена.',users:busy});
   const items=[...roles.filter(r=>!same(r,state.roles.find(o=>o.id===r.id))).map(r=>({type:'accounts',text:'Збережено права ролі: '+r.name,important:true})),...state.roles.filter(o=>!roles.some(r=>r.id===o.id)).map(o=>({type:'accounts',text:'Видалено роль: '+o.name,important:true}))];
   if(items.length)commit({...state,roles},who.name,'roles-updated',items);
   return respond(res,200,{ok:true});
  }
  if(method==='POST'&&p==='/api/team/role'){
   const b=await body(req),name=username(b.name),x=state.users.find(u=>u.name===name&&u.role!=='owner'&&u.enabled),r=state.roles.find(v=>v.id===b.role);
   if(!x||!r)fail(404,'Акаунт або роль не знайдено.');
   commit({...state,users:state.users.map(a=>a.name===name?{...a,role:r.id}:a)},who.name,'team-role-changed',[{type:'accounts',text:'Роль акаунта '+name+': '+r.name,important:true}]);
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
   dropSessions(name);
   commit({...state,users:state.users.map(a=>a.name===name?{...a,enabled:false}:a)},who.name,'team-account-disabled',[{type:'accounts',text:'Відключено акаунт: '+name}]);
   return respond(res,200,{ok:true});
  }
  fail(404,'Не знайдено.');
 }catch(e){if(!e.status)console.error('Request error:',e.code||e.name);if(!res.headersSent)respond(res,e.status||500,{error:e.status?e.message:'Не вдалося виконати операцію. Дані не перезаписано.',...(e.field?{field:e.field}:{})});else res.end()}
}
const server=tls?https.createServer({key:fs.readFileSync(process.env.SALON_TLS_KEY),cert:fs.readFileSync(process.env.SALON_TLS_CERT),minVersion:'TLSv1.2'},route):http.createServer(route);
// A large database takes a while on a slow mobile link.
server.requestTimeout=120000;server.headersTimeout=10000;
server.on('error',e=>{console.error('Не вдалося запустити сервер:',e.code);process.exit(1)});
server.listen(port,host,()=>{emit('CRM: '+origin);if(setupCode)emit('Код першого входу: '+setupCode);});

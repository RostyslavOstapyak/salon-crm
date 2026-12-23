'use strict';
// Спільні помічники, стан і збереження.
const C=Core,$=x=>document.querySelector(x), app=$('#app'),dlg=$('#dialog'),db=$('#dialog-body'), KEY='salon-crm-local-v1';
const esc=x=>String(x??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const find=(l,i)=>l.find(x=>x.id===i), clone=x=>JSON.parse(JSON.stringify(x)), today=()=>C.dateKey(), opt=(v,label,i)=>'<option value="'+esc(v)+'"'+(v===i?' selected':'')+'>'+esc(label)+'</option>';
const b=(label,act,val='',classes='')=>'<button type="button" class="btn '+classes+'" data-act="'+act+'" data-id="'+esc(val)+'">'+esc(label)+'</button>';
const fmt=n=>n===0?'0 грн':new Intl.NumberFormat('uk-UA',{maximumFractionDigits:2}).format(n)+' грн';
const dateLabel=d=>new Intl.DateTimeFormat('uk-UA',{weekday:'long',day:'numeric',month:'long'}).format(C.parseDate(d));
const times=r=>r?C.time(r.from)+' – '+C.time(r.to):'Зачинено';
const nameOf=(l,id)=>find(l,id)?.name||C.telShow(find(l,id)?.phone)||'—';
const field=(label,html,full=false)=>'<label class="field'+(full?' full':'')+'">'+label+html+'</label>';
const input=(name,type,value,extra='')=>'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+extra+'>';
const select=(name,values)=>'<select name="'+name+'">'+values+'</select>';
const status=a=>'<span class="badge '+esc(a.status)+'">'+esc(C.statuses[a.status])+'</span>';
const panel=(body,extra='')=>'<section class="panel '+extra+'">'+body+'</section>';
let S, warning='', picked=today(), filter='all', scheduler='', special=picked, search='', tm;
if(window.SalonServer)S=window.SalonServer.initial.data;else try{const raw=localStorage.getItem(KEY);S=raw?C.tidy(JSON.parse(raw)):C.sample();if(!C.valid(S))throw Error();if(!raw)localStorage.setItem(KEY,JSON.stringify(S))}catch{warning='Локальні дані не вдалося прочитати або зберегти. Перевірте налаштування браузера. Якщо маєте резервну копію, її можна відновити в «Налаштуваннях».';S=C.sample()}
function save(next){if(!C.valid(next))throw Error('Дані мають помилки. Зміни не записано.');try{localStorage.setItem(KEY,JSON.stringify(next))}catch{throw Error('Браузер не зберіг зміни. Перевірте дозволи та вільне місце.')}S=next;warning=''}
async function saveServer(next){if(!C.valid(next))throw Error('Некоректні дані.');await window.SalonServer.save(next);S=next;warning=''}
function notify(msg){const t=$('#toast');t.className='';t.textContent=msg;clearTimeout(tm);tm=setTimeout(()=>t.textContent='',4600)}
// «Відмінити»: пам'ятаємо лише змінені записи, а не всю базу.
let undoing=null;
const snap=(s,key,id)=>(s[key]||[]).find(x=>x.id===id);
// refs: [[колекція, id]]; extra повертає пов'язане, що зникло разом із записом.
async function saveUndoable(next,refs,msg,extra){
 const prev=S,list=refs.map(([key,id])=>{const old=snap(prev,key,id);return {key,id,before:old&&clone(old),at:(prev[key]||[]).indexOf(old),had:Boolean(old&&key==='bookings'&&C.slotProblem(prev,old))}});
 if(window.SalonServer)await saveServer(next);else save(next);
 for(const c of list){const now=snap(S,c.key,c.id);c.after=now&&clone(now)}
 undoing={list,extra};
 return ()=>{
  notify(msg);const t=$('#toast');t.className='undo';
  if(dlg.open)dlg.append(t);
  t.innerHTML='<span>'+esc(msg)+' ·</span>'+b('Відмінити','undo','','tiny')+'<i class="undo-bar" aria-hidden="true"></i>';
  clearTimeout(tm);tm=setTimeout(()=>{t.textContent='';t.className=''},8000);
 };
}
dlg.addEventListener('close',()=>document.body.append($('#toast')));
// true: повернено; інакше повідомлення вже показано.
async function runUndo(retry=true){
 const u=undoing;if(!u)return false;
 if(u.list.some(c=>JSON.stringify(snap(S,c.key,c.id)??null)!==JSON.stringify(c.after??null))){undoing=null;notify('Уже змінено кимось іншим.');return false}
 const n=clone(S);
 for(const c of u.list){const l=n[c.key]??=[],i=l.findIndex(x=>x.id===c.id);if(!c.before)l.splice(i,1);else if(i<0)l.splice(c.at,0,clone(c.before));else l[i]=clone(c.before)}
 u.extra?.(n);
 for(const c of u.list){
  const v=c.before;if(c.key!=='bookings'||c.had||!v||!C.occupies(v))continue;
  const a=c.after;if(a&&C.occupies(a)&&['date','start','staffId'].every(k=>a[k]===v[k]))continue;
  const p=C.slotProblem(n,v);if(p){notify('Не вдалося повернути запис: '+p);return false}
 }
 try{if(window.SalonServer)await saveServer(n);else save(n)}catch(e){
  // 409: база вже свіжа, тож перевіряємо цей запис ще раз.
  if(e.status===409&&retry)return runUndo(false);throw e;
 }
 undoing=null;return true;
}
function err(form,msg){form.querySelector('.error').textContent=msg}
function head(title,desc,action=''){return '<header class="page-head"><div><h1>'+title+'</h1><p class="sub">'+desc+'</p></div>'+action+'</header>'}
function empty(text){return '<p class="page-note">'+text+'</p>'}
const masters=()=>S.staff.filter(C.bookable);
const dayShort=d=>new Intl.DateTimeFormat('uk-UA',{weekday:'short',day:'numeric',month:'short'}).format(C.parseDate(d));
const isOwner=()=>!window.SalonServer||window.SalonServer.user.role==='owner';
const can=k=>isOwner()||Boolean(window.SalonServer.user.perms[k]);
const ownOnly=()=>!isOwner()&&can('bookOwn'), ownCard=id=>!ownOnly()||id===window.SalonServer.user.card;
const actions={},forms={};

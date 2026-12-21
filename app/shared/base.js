'use strict';
// Спільні помічники, стан і збереження.
const C=Core,$=x=>document.querySelector(x), app=$('#app'),dlg=$('#dialog'),db=$('#dialog-body'), KEY='salon-crm-local-v1';
const esc=x=>String(x??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const find=(l,i)=>l.find(x=>x.id===i), clone=x=>JSON.parse(JSON.stringify(x)), today=()=>C.dateKey(), opt=(v,label,i)=>'<option value="'+esc(v)+'"'+(v===i?' selected':'')+'>'+esc(label)+'</option>';
const b=(label,act,val='',classes='')=>'<button type="button" class="btn '+classes+'" data-act="'+act+'" data-id="'+esc(val)+'">'+esc(label)+'</button>';
const fmt=n=>n===0?'0 грн':new Intl.NumberFormat('uk-UA',{maximumFractionDigits:2}).format(n)+' грн';
const dateLabel=d=>new Intl.DateTimeFormat('uk-UA',{weekday:'long',day:'numeric',month:'long'}).format(C.parseDate(d));
const times=r=>r?C.time(r.from)+' – '+C.time(r.to):'Зачинено';
const nameOf=(l,id)=>find(l,id)?.name||'—';
const field=(label,html,full=false)=>'<label class="field'+(full?' full':'')+'">'+label+html+'</label>';
const input=(name,type,value,extra='')=>'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+extra+'>';
const select=(name,values)=>'<select name="'+name+'">'+values+'</select>';
const status=a=>'<span class="badge '+esc(a.status)+'">'+esc(C.statuses[a.status])+'</span>';
const panel=(body,extra='')=>'<section class="panel '+extra+'">'+body+'</section>';
let S, warning='', picked=today(), filter='all', scheduler='', special=picked, search='', tm;
if(window.SalonServer)S=window.SalonServer.initial.data;else try{const raw=localStorage.getItem(KEY);S=raw?JSON.parse(raw):C.sample();if(!C.valid(S))throw Error();if(!raw)localStorage.setItem(KEY,JSON.stringify(S))}catch{warning='Локальні дані не вдалося прочитати або зберегти. Перевірте налаштування браузера. Якщо маєте резервну копію, її можна відновити в «Налаштуваннях».';S=C.sample()}
function save(next){if(!C.valid(next))throw Error('Дані мають помилки. Зміни не записано.');try{localStorage.setItem(KEY,JSON.stringify(next))}catch{throw Error('Браузер не зберіг зміни. Перевірте дозволи та вільне місце.')}S=next;warning=''}
async function saveServer(next){if(!C.valid(next))throw Error('Некоректні дані.');await window.SalonServer.save(next);S=next;warning=''}
function notify(msg){const t=$('#toast');t.textContent=msg;clearTimeout(tm);tm=setTimeout(()=>t.textContent='',4600)}
function err(form,msg){form.querySelector('.error').textContent=msg}
function head(title,desc,action=''){return '<header class="page-head"><div><p class="eyebrow">Робочий простір <span aria-hidden="true">/</span> CRM</p><h1>'+title+'</h1><p class="sub">'+desc+'</p></div>'+action+'</header>'}
function empty(text){return '<p class="page-note">'+text+'</p>'}
const masters=()=>S.staff.filter(C.bookable);
const dayShort=d=>new Intl.DateTimeFormat('uk-UA',{weekday:'short',day:'numeric',month:'short'}).format(C.parseDate(d));
const isOwner=()=>!window.SalonServer||window.SalonServer.user.role==='owner';
const can=k=>isOwner()||Boolean(window.SalonServer.user.perms[k]);
const ownOnly=()=>!isOwner()&&can('bookOwn'), ownCard=id=>!ownOnly()||id===window.SalonServer.user.card;
const actions={},forms={};

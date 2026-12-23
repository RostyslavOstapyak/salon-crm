'use strict';
// Імпорт клієнтів і послуг з CSV: лише власник, спершу попередній перегляд, наявні дані не змінюються.
let imp=null;
function importPanel(){
 return panel('<h2>Імпорт із CSV</h2><p class="sub">Перенесення клієнтів і послуг з іншої програми (наприклад, EasyWeek). Додаються лише нові; наявні не змінюються. Файл Excel спершу збережіть як CSV.</p><div class="actions"><label class="field">Що імпортувати<select id="import-kind">'+opt('clients','Клієнти','clients')+opt('services','Послуги','clients')+'</select></label><label class="btn" for="import-file">Вибрати CSV-файл</label><input id="import-file" type="file" accept=".csv,.tsv,.txt,text/csv" hidden></div>');
}
// Excel зберігає CSV у UTF-8, UTF-16 («Текст Unicode») або в кодуванні Windows-1251.
function decodeCsv(buf){
 const b=new Uint8Array(buf);
 if(b[0]===0x50&&b[1]===0x4b)throw Error('Це файл Excel. Збережіть його як «CSV UTF-8» і виберіть ще раз.');
 if(b[0]===0xff&&b[1]===0xfe)return new TextDecoder('utf-16le').decode(b);
 try{return new TextDecoder('utf-8',{fatal:true}).decode(b)}catch{return new TextDecoder('windows-1251').decode(b)}
}
const impPlanNow=()=>C.impPlan(S,imp.kind,imp.rows,imp.map);
function importPreview(){
 const p=impPlanNow(),svc=imp.kind==='services';
 $('#import-preview').innerHTML='<p role="status"><strong>Буде додано '+C.plural(p.add.length,svc?['послугу','послуги','послуг']:['клієнта','клієнтів','клієнтів'])+'</strong>, пропущено як дублі за '+(svc?'назвою':'телефоном чи ім’ям')+': '+p.dup+(p.bad?', з помилками: '+p.bad:'')+'.</p>'+p.add.slice(0,5).map(x=>'<div class="notice">'+esc(svc?x.name+' · '+x.duration+' хв · '+fmt(x.price):[x.name,C.telShow(x.phone)].filter(Boolean).join(' · '))+'</div>').join('');
 db.querySelector('[data-act=import-apply]').disabled=!p.add.length;
}
function importDialog(){
 openDialog('Імпорт: '+(imp.kind==='services'?'послуги':'клієнти'),'<p class="sub">Рядків у файлі: '+imp.rows.length+'. Перевірте, яка колонка куди потрапляє.</p><div class="form-grid">'+Object.entries(C.impFields[imp.kind]).map(([k,[label]])=>field(label,'<select name="imp-'+k+'">'+opt('-1','Не імпортувати',String(imp.map[k]))+imp.head.map((h,i)=>opt(String(i),h||'Колонка '+(i+1),String(imp.map[k]))).join('')+'</select>')).join('')+'</div>'+(imp.kind==='services'?'<p class="sub">Після імпорту вкажіть у «Послугах», хто виконує кожну.</p>':'')+'<div id="import-preview"></div><div class="form-actions">'+b('Імпортувати','import-apply','','primary')+'</div>');
 importPreview();
}
async function importFile(file,kind){
 if(file.size>5e6)throw Error('Файл завеликий: до 5 МБ.');
 const [head,...rows]=C.csvParse(decodeCsv(await file.arrayBuffer()));
 if(!rows.length)throw Error('У файлі немає рядків з даними. Перший рядок — назви колонок.');
 imp={kind,head,rows,map:C.impGuess(kind,head)};importDialog();
}
actions['import-apply']=async()=>{
 if(!isOwner())return;const p=impPlanNow();if(!p.add.length)return;
 const n=clone(S);n[imp.kind].push(...p.add);
 if(window.SalonServer)window.SalonServer.importing=true;
 try{await saveNow(n)}catch(e){notify(e.message);return}
 imp=null;dlg.close();render();notify('Імпортовано: '+p.add.length+'.');
};
document.addEventListener('change',async e=>{
 const t=e.target;
 if(t.id==='import-file'&&t.files[0]&&isOwner()){try{await importFile(t.files[0],$('#import-kind').value)}catch(x){notify(x.message)}finally{t.value=''}}
 else if(imp&&t.name?.startsWith('imp-')){imp.map[t.name.slice(4)]=Number(t.value);importPreview()}
});

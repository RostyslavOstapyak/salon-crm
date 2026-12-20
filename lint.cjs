'use strict';
const fs=require('fs'),path=require('path');
const files=['.','server'].flatMap(d=>fs.readdirSync(d).filter(f=>/\.(js|cjs|css|html)$/.test(f)).map(f=>path.join(d,f)));
const marker=/\b(todo|fixme|hack|xxx|workaround|known issue|later|temporary)\b|потім|пізніше|тимчасово|виправити згодом|баг/i;
const comment=/(?:^|[^:\\'"`])\/\/(.*)$|\/\*([\s\S]*?)\*\/|<!--([\s\S]*?)-->/gm;
const problems=[];
for(const f of files){
 const text=fs.readFileSync(f,'utf8');
 for(const m of text.matchAll(comment)){
  const body=m[1]??m[2]??m[3]??'';
  if(marker.test(body))problems.push(f+':'+(text.slice(0,m.index).split('\n').length)+'  '+body.trim().slice(0,90));
 }
}
const same=['app.js','styles.css','index.html','theme.js'].filter(f=>fs.readFileSync(f,'utf8')!==fs.readFileSync(path.join('server',f),'utf8'));
for(const f of same)problems.push(f+': корінь і server/ відрізняються, скопіюйте server/'+f+' у корінь');
if(problems.length){console.error('Знайдено проблеми:\n'+problems.join('\n'));process.exit(1)}
console.log('LINT OK: '+files.length+' файлів, відкладених коментарів немає, копії збігаються');

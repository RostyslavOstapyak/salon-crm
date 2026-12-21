'use strict';
const fs=require('fs'),path=require('path');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?(['.git','server-data','node_modules'].includes(e.name)?[]:walk(path.join(d,e.name))):[path.join(d,e.name)]);
const files=walk('.').filter(f=>/\.(js|cjs|css|html)$/.test(f));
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
const listed=[...fs.readFileSync('index.html','utf8').matchAll(/src="(app\/[^"]+)"/g)].map(m=>path.normalize(m[1]));
const scripts=files.filter(f=>f.startsWith('app'+path.sep));
for(const f of scripts)if(!listed.includes(f))problems.push(f+': не підключений в index.html');
for(const f of listed)if(!scripts.includes(f))problems.push(f+': є в index.html, але файлу немає');
if(problems.length){console.error('Знайдено проблеми:\n'+problems.join('\n'));process.exit(1)}
console.log('LINT OK: '+files.length+' файлів, відкладених коментарів немає, усі скрипти підключені');

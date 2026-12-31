import { mkdirSync, copyFileSync } from 'node:fs';
mkdirSync('dist/src',{recursive:true});
copyFileSync('src/index.js','dist/src/index.js');
for(const file of ['index.html','app.js','style.css']) copyFileSync('web/'+file,'dist/'+file);
console.log('Built static offline browser app in dist/.');

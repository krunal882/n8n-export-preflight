import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
for (const folder of ['src','bin','scripts','test','web']) {
  for (const name of readdirSync(folder)) {
    const path=join(folder,name);
    if (/\.(?:js|mjs)$/.test(name)) {
      const result=spawnSync(process.execPath,['--check',path],{stdio:'inherit'});
      if (result.status!==0) process.exit(1);
    }
  }
}
for(const folder of ['examples']) for(const name of readdirSync(folder)){
  if(name.endsWith('.json')) JSON.parse(readFileSync(join(folder,name),'utf8'));
}
console.log('Syntax and example checks passed.');

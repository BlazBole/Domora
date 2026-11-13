import {spawnSync} from 'node:child_process';
for(const environment of ['production','development']){
 console.log('Preizkus okolja:',environment);
 const r=spawnSync(process.execPath,['--import','tsx','tests/integration.mjs'],{stdio:'inherit',env:{...process.env,DOMORA_ENV:environment}});
 if(r.status!==0)process.exit(r.status??1);
}

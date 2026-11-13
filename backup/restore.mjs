import pg from 'pg';
import { spawn } from 'node:child_process';
import { mkdtemp, readdir, rm, cp, readFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
const file=process.argv[2];
if(!process.argv.includes('--confirm')||!/^(?:\d{4}-\d{2}-\d{2}\/)?domora-[\w.-]+\.tar\.gz$/.test(file||''))throw new Error('Neveljavna kopija ali manjka --confirm.');
const archive=path.join('/data/backups',file),tmp=await mkdtemp(path.join(os.tmpdir(),'domora-restore-'));
function run(cmd,args,env={}){return new Promise((resolve,reject)=>{const p=spawn(cmd,args,{stdio:['ignore','pipe','inherit'],env:{...process.env,...env}});let out='';p.stdout.on('data',d=>out+=d);p.on('error',reject);p.on('exit',c=>c===0?resolve(out):reject(new Error(`${cmd}: exit ${c}`)));});}
try{
  const listing=await run('tar',['-tzf',archive]);
  const names=listing.trim().split('\n');if(!names.includes('database.dump')||!names.includes('manifest.json')||names.some(n=>!['database.dump','manifest.json','uploads/'].includes(n)&&!/^uploads\/[a-f0-9-]{36}$/.test(n)))throw new Error('Arhiv nima pričakovane strukture.');
  const details=await run('tar',['-tvzf',archive]);if(details.split('\n').filter(Boolean).some(line=>!['-','d'].includes(line[0])))throw new Error('Arhiv vsebuje nedovoljene povezave.');
  await run('tar',['-xzf',archive,'-C',tmp]);
  const manifest=JSON.parse(await readFile(path.join(tmp,'manifest.json'),'utf8'));if(manifest.app!=='Domora'||manifest.version!==1)throw new Error('Nezdružljiva kopija.');
  const u=new URL(process.env.DATABASE_URL);const env={PGHOST:u.hostname,PGPORT:u.port||'5432',PGUSER:decodeURIComponent(u.username),PGPASSWORD:decodeURIComponent(u.password),PGDATABASE:u.pathname.slice(1)};
  await run('pg_restore',['--clean','--if-exists','--no-owner','--no-privileges','--exit-on-error','--single-transaction','--dbname',env.PGDATABASE,path.join(tmp,'database.dump')],env);
  const uploads=process.env.UPLOAD_DIR||'/data/uploads';for(const f of await readdir(uploads))await rm(path.join(uploads,f),{recursive:true,force:true});
  await cp(path.join(tmp,'uploads'),uploads,{recursive:true,force:true});
  const client=new pg.Client({connectionString:process.env.DATABASE_URL});await client.connect();try{await client.query('DELETE FROM "Session"');await client.query('DELETE FROM "Verification"');}finally{await client.end();}
  console.log('Baza in dokumenti so obnovljeni. Seje so razveljavljene.');
}finally{await rm(tmp,{recursive:true,force:true});}

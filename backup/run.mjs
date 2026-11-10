import pg from 'pg';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readdir, rm, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
process.umask(0o077);
const backupDir=process.env.BACKUP_DIR||'/data/backups';
function run(cmd,args,env={}){return new Promise((resolve,reject)=>{const p=spawn(cmd,args,{stdio:'inherit',env:{...process.env,...env}});p.on('error',reject);p.on('exit',c=>c===0?resolve():reject(new Error(`${cmd}: exit ${c}`)));});}
async function backup(){
  if(process.env.DOMORA_ENV==='development')throw new Error('Dnevne kopije so v razvoju izključene.');
  const client=new pg.Client({connectionString:process.env.DATABASE_URL});const tmp=await mkdtemp(path.join(os.tmpdir(),'domora-'));
  let staged;
  try{
    await client.connect();await client.query('SELECT pg_advisory_lock(43874388)');
    await mkdir(backupDir,{recursive:true});
    // Lock blocks application writes until both the database snapshot and files have been captured.
    const url=new URL(process.env.DATABASE_URL);
    const pgEnv={PGHOST:url.hostname,PGPORT:url.port||'5432',PGUSER:decodeURIComponent(url.username),PGPASSWORD:decodeURIComponent(url.password),PGDATABASE:url.pathname.slice(1)};
    await run('pg_dump',['--format=custom','--file',path.join(tmp,'database.dump')],pgEnv);
    await writeFile(path.join(tmp,'manifest.json'),JSON.stringify({app:'Domora',version:1,createdAt:new Date().toISOString(),postgresMajor:17}));
    const filename=`domora-${new Date().toISOString().replace(/[:.]/g,'-')}.tar.gz`;
    staged=path.join(backupDir,filename+'.partial');
    await run('tar',['-czf',staged,'-C',tmp,'database.dump','manifest.json','-C',path.dirname(process.env.UPLOAD_DIR||'/data/uploads'),path.basename(process.env.UPLOAD_DIR||'/data/uploads')]);
    await rename(staged,path.join(backupDir,filename));
    const old=(await readdir(backupDir)).filter(f=>/^domora-.*\.tar\.gz$/.test(f)&&f!==process.env.BACKUP_PROTECT).sort().reverse().slice(30);
    for(const f of old)await rm(path.join(backupDir,f));
    const cleanup=await client.query("SELECT to_regclass('public.\"AppLimit\"') AS name");
    if(cleanup.rows[0].name)await client.query('DELETE FROM "AppLimit" WHERE "expiresAt" < NOW()');
    console.log('Varnostna kopija ustvarjena:',filename);
  }finally{await client.query('SELECT pg_advisory_unlock(43874388)').catch(()=>{});await client.end().catch(()=>{});await rm(tmp,{recursive:true,force:true});if(staged)await rm(staged,{force:true});}
}
if(process.argv.includes('--once')){try{await backup();}catch(e){console.error(e.message);process.exitCode=1;}}
else{let stopped=false;process.on('SIGTERM',()=>{stopped=true;process.exit(0);});while(!stopped){try{await backup();}catch(e){console.error('Kopija ni uspela:',e.message);}await new Promise(r=>setTimeout(r,86400000));}}

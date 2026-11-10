import pg from 'pg';
import { readdir,rm } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
export const resetSql='TRUNCATE TABLE "Household", "Verification", "RateLimit", "AppLimit" RESTART IDENTITY CASCADE';
export function assertResetTarget(env,confirmed){
 if(!confirmed||env.DOMORA_ENV!=='production'||env.DOMORA_RESET_TARGET!=='domora-local-production'||env.UPLOAD_DIR!=='/app/uploads')throw new Error('Čiščenje je dovoljeno samo za izrecno izbrano lokalno produkcijo.');
 const url=new URL(env.DATABASE_URL);if(url.hostname!=='database'||url.pathname!=='/domora'||decodeURIComponent(url.username)!=='domora')throw new Error('Napačna ciljna baza.');
}
export async function wipe(){
 assertResetTarget(process.env,process.argv.includes('--confirm'));
 const c=new pg.Client({connectionString:process.env.DATABASE_URL});await c.connect();
 try{await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(43874388)');await c.query(resetSql);await c.query('COMMIT');}catch(e){await c.query('ROLLBACK');throw e;}finally{await c.end();}
 for(const f of await readdir('/app/uploads'))await rm(path.join('/app/uploads',f),{recursive:true,force:true});
 console.log('Izbrisani so vsi aplikacijski podatki, računi in priponke produkcije. Migracije in varnostne kopije so ohranjene.');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)await wipe();

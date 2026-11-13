import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mkdtemp,cp,rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { parseEnv } from 'node:util';
import { PGlite } from '@electric-sql/pglite';
import { prepare } from '../scripts/setup-worktrees.mjs';
import { resolveInstance,composeArgs,git } from '../scripts/instance.mjs';
import { resetSql,assertResetTarget } from '../scripts/wipe-prod-data.mjs';
test('Reset zavrne razvoj, drugo bazo, drugo pot in manjkajočo potrditev',()=>{
 const env={DOMORA_ENV:'production',DOMORA_RESET_TARGET:'domora-local-production',DATABASE_URL:'postgresql://domora:test@database:5432/domora',UPLOAD_DIR:'/app/uploads'};
 assert.doesNotThrow(()=>assertResetTarget(env,true));
 for(const bad of [{...env,DOMORA_ENV:'development'},{...env,DATABASE_URL:'postgresql://domora_dev:test@database/domora_dev'},{...env,UPLOAD_DIR:'/data'},{...env,DOMORA_RESET_TARGET:''}])assert.throws(()=>assertResetTarget(bad,true));
 assert.throws(()=>assertResetTarget(env,false));
});
test('Reset izprazni podatke in račune ter ohrani zgodovino migracij',async()=>{
 const db=await PGlite.create();try{
  for(const f of fs.readdirSync(new URL('../prisma/migrations/',import.meta.url)).filter(f=>/^\d/.test(f)).sort())await db.exec(fs.readFileSync(new URL('../prisma/migrations/'+f+'/migration.sql',import.meta.url),'utf8'));
  await db.exec(`CREATE TABLE "_prisma_migrations" (id text);INSERT INTO "_prisma_migrations" VALUES ('retained');INSERT INTO "Household" (id,name) VALUES ('h','Test');INSERT INTO "User" (id,name,email,"householdId","updatedAt") VALUES ('u','Test','test@example.test','h',NOW());INSERT INTO "HouseholdMember" (id,"householdId",name,"normalizedName") VALUES ('m','h','Test','test');INSERT INTO "Folder" (id,"householdId",name) VALUES ('f','h','Docs');INSERT INTO "Document" (id,"householdId","folderId",title,"originalName","storageKey",mime,size) VALUES ('d','h','f','test','test.pdf','key','application/pdf',100);`);
  await db.exec('BEGIN;'+resetSql+';COMMIT;');
  for(const table of ['Household','User','HouseholdMember','Document','Folder'])assert.equal((await db.query(`SELECT COUNT(*)::int AS n FROM "${table}"`)).rows[0].n,0);
  assert.equal((await db.query('SELECT * FROM "_prisma_migrations"')).rows.length,1);
 }finally{await db.close();}
});
test('Delovni drevesi imata ločene skrivnosti, veji in fiksni Compose imeni',async()=>{
 const tmp=await mkdtemp(path.join(os.tmpdir(),'domora-worktrees-')),prod=path.join(tmp,'Domora'),dev=path.join(tmp,'Domora-razvoj');fs.mkdirSync(prod);
 try{
  await cp(new URL('../scripts',import.meta.url),path.join(prod,'scripts'),{recursive:true});
  for(const f of ['.gitignore','README.md','compose.yaml','compose.razvoj.yaml'])fs.copyFileSync(new URL('../'+f,import.meta.url),path.join(prod,f));
  const secret='a'.repeat(64);fs.writeFileSync(path.join(prod,'.env'),`APP_PORT=4387\nAPP_URL=http://localhost:4387\nPOSTGRES_PASSWORD=${secret}\nBETTER_AUTH_SECRET=${secret}\nSMTP_HOST=example.test\nMAIL_FROM=example@example.test\n`);
  git(prod,['init','-b','main']);git(prod,['config','user.name','Domora Test']);git(prod,['config','user.email','test@example.test']);
  prepare(prod,dev);
  const prodEnv=parseEnv(fs.readFileSync(path.join(prod,'.env'),'utf8')),devEnv=parseEnv(fs.readFileSync(path.join(dev,'.env'),'utf8'));
  assert.equal(prodEnv.POSTGRES_PASSWORD,secret);assert.notEqual(devEnv.POSTGRES_PASSWORD,secret);assert.notEqual(devEnv.BETTER_AUTH_SECRET,secret);assert.notEqual(devEnv.APP_PORT,prodEnv.APP_PORT);
  assert.equal(git(prod,['branch','--show-current']),'main');assert.equal(git(dev,['branch','--show-current']),'develop');
  assert.ok(!git(prod,['ls-files']).split('\n').some(f=>f==='.env'||f==='.domora-instance.json'));
  const a=resolveInstance('prod',prod),b=resolveInstance('razvoj',dev);
  assert.equal(a.project,'domora');assert.equal(b.project,'domora-razvoj');assert.notEqual(a.file,b.file);
  assert.ok(composeArgs(b,['up']).includes('domora-razvoj'));assert.throws(()=>resolveInstance('prod',dev));
  git(prod,['switch','-c','other']);assert.throws(()=>resolveInstance('prod',prod));
 }finally{await rm(tmp,{recursive:true,force:true});}
});

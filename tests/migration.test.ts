import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
test('Nadgradnja 1.0 ohrani dokumente in zneske ter poveže stare plačnike',async()=>{
 const db=await PGlite.create();try{
  await db.exec(fs.readFileSync(new URL('../prisma/migrations/202611060001_init/migration.sql',import.meta.url),'utf8'));
  await db.exec(`INSERT INTO "Household" (id,name) VALUES ('h','Naš dom'),('empty','Prazni dom');
  INSERT INTO "User" (id,name,email,"householdId",role,"updatedAt") VALUES ('u','Blaž','blaz@example.test','h','OWNER',NOW());
  INSERT INTO "Category" (id,"householdId",name) VALUES ('c','h','Dom');
  INSERT INTO "Recurring" (id,"householdId",title,"amountCents",kind,"categoryId","nextDue","anchorDay",payer) VALUES ('r','h','Kredit',35000,'EXPENSE','c','2026-11-15',15,'Partnerka');
  INSERT INTO "Transaction" (id,"householdId",title,"amountCents",kind,date,"categoryId",payer,"recurringId") VALUES ('t','h','Kredit',35000,'EXPENSE','2026-10-15','c','  Partnerka  ','r'),('blank','h','Voda',2300,'EXPENSE','2026-11-01','c','',NULL),('case','h','Elektrika',9000,'EXPENSE','2026-11-02','c','partnerka',NULL);
  INSERT INTO "Folder" (id,"householdId",name) VALUES ('f','h','Dokumenti');
  INSERT INTO "Document" (id,"householdId","folderId",title,"originalName","storageKey",mime,size,"transactionId") VALUES ('d','h','f','Račun','racun.pdf','file-key','application/pdf',1000,'t');`);
  await db.exec(fs.readFileSync(new URL('../prisma/migrations/202611060002_family/migration.sql',import.meta.url),'utf8'));
  const rows=(await db.query<{id:string;name:string;amountCents:number}>(`SELECT t.id,m.name,t."amountCents" FROM "Transaction" t JOIN "HouseholdMember" m ON m.id=t."memberId" ORDER BY t.id`)).rows;
  assert.equal(rows.length,3);assert.equal(rows.find(r=>r.id==='blank')?.name,'Blaž');assert.equal(rows.find(r=>r.id==='t')?.amountCents,35000);
  const ids=(await db.query<{memberId:string}>(`SELECT "memberId" FROM "Transaction" WHERE id IN ('t','case')`)).rows;assert.equal(ids[0].memberId,ids[1].memberId);
  assert.equal((await db.query(`SELECT * FROM "Document" WHERE id='d' AND "storageKey"='file-key' AND "transactionId"='t'`)).rows.length,1);
  assert.equal((await db.query<{completedOccurrences:number}>(`SELECT "completedOccurrences" FROM "Recurring" WHERE id='r'`)).rows[0].completedOccurrences,1);
  assert.equal((await db.query(`SELECT * FROM "HouseholdMember" WHERE "householdId"='empty'`)).rows.length,1);
  assert.equal((await db.query(`SELECT * FROM "User" WHERE id='u'`)).rows.length,1);
 }finally{await db.close();}
});

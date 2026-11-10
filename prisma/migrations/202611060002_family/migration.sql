BEGIN;
-- Preserve the existing login, documents, ledger and recurring templates.
CREATE TABLE "HouseholdMember" (
  "id" TEXT NOT NULL,
  "householdId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "normalizedName" TEXT NOT NULL,
  "color" TEXT NOT NULL DEFAULT '#3d7c6b',
  "archived" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "HouseholdMember_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "HouseholdMember_householdId_normalizedName_key" ON "HouseholdMember"("householdId", "normalizedName");
CREATE INDEX "HouseholdMember_householdId_idx" ON "HouseholdMember"("householdId");
ALTER TABLE "HouseholdMember" ADD CONSTRAINT "HouseholdMember_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TEMP TABLE "_domora_primary_member" AS
SELECT h.id AS "householdId", COALESCE(NULLIF(btrim((SELECT u.name FROM "User" u WHERE u."householdId"=h.id ORDER BY CASE WHEN u.role='OWNER' THEN 0 ELSE 1 END,u."createdAt",u.id LIMIT 1)),''),'Glavni član') AS name FROM "Household" h;
WITH candidates AS (
  SELECT "householdId",name,0 AS priority FROM "_domora_primary_member"
  UNION ALL SELECT "householdId",btrim(payer),1 FROM "Transaction" WHERE btrim(payer)<>''
  UNION ALL SELECT "householdId",btrim(payer),2 FROM "Recurring" WHERE btrim(payer)<>''
), names AS (
  SELECT DISTINCT ON ("householdId",lower(name)) "householdId",name,lower(name) AS normalized FROM candidates ORDER BY "householdId",lower(name),priority,name
)
INSERT INTO "HouseholdMember" (id,"householdId",name,"normalizedName") SELECT 'hm_'||md5("householdId"||':'||normalized),"householdId",name,normalized FROM names;
UPDATE "HouseholdMember" SET color=(ARRAY['#3d7c6b','#638db4','#c99c55','#9178ac','#c47f8c','#d28c61'])[1+mod(('x'||substr(md5(id),1,6))::bit(24)::int,6)];
ALTER TABLE "Transaction" ADD COLUMN "memberId" TEXT;
ALTER TABLE "Recurring" ADD COLUMN "memberId" TEXT,
 ADD COLUMN "amountMode" TEXT NOT NULL DEFAULT 'FIXED',
 ADD COLUMN "totalOccurrences" INTEGER,
 ADD COLUMN "completedOccurrences" INTEGER NOT NULL DEFAULT 0,
 ADD COLUMN "endDate" DATE,
 ADD COLUMN "finished" BOOLEAN NOT NULL DEFAULT false;
UPDATE "Transaction" t SET "memberId"=m.id FROM "_domora_primary_member" p,"HouseholdMember" m WHERE p."householdId"=t."householdId" AND m."householdId"=t."householdId" AND m."normalizedName"=lower(COALESCE(NULLIF(btrim(t.payer),''),p.name));
UPDATE "Recurring" r SET "memberId"=m.id FROM "_domora_primary_member" p,"HouseholdMember" m WHERE p."householdId"=r."householdId" AND m."householdId"=r."householdId" AND m."normalizedName"=lower(COALESCE(NULLIF(btrim(r.payer),''),p.name));
UPDATE "Recurring" r SET "completedOccurrences"=(SELECT COUNT(*)::int FROM "Transaction" t WHERE t."recurringId"=r.id);
ALTER TABLE "Transaction" ALTER COLUMN "memberId" SET NOT NULL;
ALTER TABLE "Recurring" ALTER COLUMN "memberId" SET NOT NULL;
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "HouseholdMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Recurring" ADD CONSTRAINT "Recurring_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "HouseholdMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
DROP TABLE "_domora_primary_member";

COMMIT;

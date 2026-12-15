import test from 'node:test';
import assert from 'node:assert/strict';
import { money, dateValue, nextOccurrence, csvCell, fileType, folderDescendants } from '../src/lib/domain';
test('Denar je natančen v centih, decimalna vejica je podprta',()=>{assert.equal(money.parse('0,10')+money.parse('0.20'),30);assert.equal(money.parse('1234,56'),123456);for(const value of ['-1','0','NaN','1e3','12.999','99999999'])assert.equal(money.safeParse(value).success,false);});
test('Datumi zavrnejo neobstoječe dni',()=>{assert.equal(dateValue.safeParse('2026-02-30').success,false);assert.equal(dateValue.safeParse('2028-02-29').success,true);});
test('Mesečne obveznosti ohranijo izvirni dan po februarju',()=>{const feb=nextOccurrence(new Date('2026-01-31T00:00:00Z'),'MONTHLY',31);assert.equal(feb.toISOString().slice(0,10),'2026-02-28');assert.equal(nextOccurrence(feb,'MONTHLY',31).toISOString().slice(0,10),'2026-03-31');assert.equal(nextOccurrence(new Date('2028-02-29T00:00:00Z'),'YEARLY',29).toISOString().slice(0,10),'2029-02-28');});
test('CSV prepreči formule in pravilno ubeži narekovaje',()=>{assert.equal(csvCell('=HYPERLINK("x")'),'"\'=HYPERLINK(""x"")"');assert.equal(csvCell('navaden;vnos'),'"navaden;vnos"');});
test('Tip priponke se preverja po vsebini',()=>{assert.equal(fileType(Buffer.from('%PDF-1.7 test')),'application/pdf');assert.equal(fileType(Buffer.from('<svg onload=alert(1)>')),null);assert.equal(fileType(Buffer.from('<script>test</script>')),null);});
test('Podmape vključujejo vse ravni brez neskončnih ciklov',()=>{const rows=[{id:'a',parentId:null},{id:'b',parentId:'a'},{id:'c',parentId:'b'},{id:'d',parentId:null}];assert.deepEqual([...folderDescendants(rows,'a')],['a','b','c']);assert.equal(folderDescendants([{id:'a',parentId:'b'},{id:'b',parentId:'a'}],'a').size,2);});

import {safeFilename,completeUpload,categorySchema} from '../src/lib/domain';
test('Prenos uporablja končnico preverjene vsebine, odstrani poti in obrat smeri',()=>{
 assert.equal(safeFilename('../Račun\u202e.exe','application/pdf'),'Račun.pdf');
 assert.equal(completeUpload(Buffer.from('%PDF-1.7\ntruncated'),'application/pdf'),false);
 assert.equal(completeUpload(Buffer.from('%PDF-1.7\nx\n%%EOF'),'application/pdf'),true);
 assert.equal(csvCell('\u200b=1+1'),"\"'\u200b=1+1\"");
 assert.equal(categorySchema.parse({name:'Dom',kind:'EXPENSE',color:'#112233',budget:'0.00'}).budget,0);
});

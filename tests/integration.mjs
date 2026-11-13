// Disposable, in-memory PostgreSQL-compatible WASM database and local fake SMTP.
// Does not read .env, connect to a real mailbox, or touch the application's database.
import fs from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { SMTPServer } from 'smtp-server';
async function freePort(){return new Promise((resolve,reject)=>{const s=net.createServer();s.on('error',reject);s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});}
const sqlPort=await freePort(),smtpPort=await freePort();
const dir=await mkdtemp(path.join(os.tmpdir(),'domora-integration-'));
const env={APP_URL:'http://localhost:4387',BETTER_AUTH_SECRET:randomBytes(48).toString('hex'),DATABASE_URL:`postgresql://domora:test@127.0.0.1:${sqlPort}/domora`,SMTP_HOST:'127.0.0.1',SMTP_PORT:String(smtpPort),SMTP_SECURE:'false',SMTP_REQUIRE_TLS:'false',SMTP_USER:'',SMTP_PASSWORD:'',MAIL_FROM:'Domora <test@example.test>',UPLOAD_DIR:dir};
Object.assign(process.env,env);
const engine=await PGlite.create();
for(const dir of fs.readdirSync(new URL('../prisma/migrations/',import.meta.url)).filter(f=>/^\d/.test(f)).sort())await engine.exec(fs.readFileSync(new URL('../prisma/migrations/'+dir+'/migration.sql',import.meta.url),'utf8'));
const server=new PGLiteSocketServer({db:engine,port:sqlPort,host:'127.0.0.1',maxConnections:30});await server.start();
const mails=[];
const smtp=new SMTPServer({authOptional:true,disabledCommands:['STARTTLS'],onData(stream,session,cb){let body='';stream.on('data',d=>body+=d);stream.on('end',()=>{mails.push(body);cb();});}});
await new Promise(r=>smtp.listen(smtpPort,'127.0.0.1',r));
const {NextRequest}=await import('next/server.js');
const appRoutes=await import('../src/app/api/[...path]/route.ts');
const authRoutes=await import('../src/app/api/auth/[...all]/route.ts');
const {db}=await import('../src/lib/db.ts');
const base=env.APP_URL;
try {
const jar=new Map();
async function req(url,method='GET',body,expect=200,cookieJar=jar){
 const request=new NextRequest(base+url,{method,headers:{Origin:env.APP_URL,...(body instanceof FormData?{}:{'Content-Type':'application/json'}),Cookie:[...cookieJar].map(([k,v])=>k+'='+v).join('; ')},body:body instanceof FormData?body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});
 const routes=url.startsWith('/api/auth/')?authRoutes:appRoutes;const r=await routes[method](request,{params:Promise.resolve({path:url.replace('/api/','').split('/')})});
 for(const c of r.headers.getSetCookie()){const [pair]=c.split(';');const i=pair.indexOf('=');cookieJar.set(pair.slice(0,i),pair.slice(i+1));}
 const t=await r.text();let d;try{d=JSON.parse(t);}catch{d=t;}if(r.status!==expect){console.log('FAIL',url,r.status,d);throw new Error('Unexpected response');}return d;
}
await req('/api/register','POST',{household:'Testni dom',name:'Testni uporabnik',email:'test@example.test',password:'DomoraTestOnly123!'},201);
console.log('owner created');
const login=await req('/api/auth/sign-in/email','POST',{email:'test@example.test',password:'DomoraTestOnly123!'});assert.equal(login.twoFactorRedirect,true);console.log('MFA required');
await req('/api/data','GET',undefined,401);
await req('/api/auth/two-factor/send-otp','POST',{});
const code=mails.at(-1).match(/\b\d{6}\b/)[0];
await req('/api/auth/two-factor/verify-otp','POST',{code:code==='000000'?'111111':'000000'},401);
await req('/api/auth/two-factor/verify-otp','POST',{code});
console.log('MFA verified');
assert.ok([...jar.keys()].some(k=>k.startsWith(process.env.DOMORA_ENV==='development'?'domora-dev.':'domora.')));
const data=await req('/api/data');assert.equal(data.categories.length,9);assert.equal(data.user.role,'OWNER');const primary=data.members[0];assert.ok(primary.id);
const partner=await req('/api/members','POST',{name:'Partnerka',color:'#638db4'},201);assert.equal(await db.user.count(),1);
await req('/api/members','POST',{name:'partnerka',color:'#638db4'},409);
await req('/api/auth/sign-up/email','POST',{},403);
const cat=await req('/api/categories','POST',{name:'Avto',kind:'EXPENSE',color:'#638db4',budget:'250',parentId:null});
const sub=await req('/api/categories','POST',{name:'Gorivo',kind:'EXPENSE',color:'#638db4',budget:'100',parentId:cat.id});
const tx=await req('/api/transactions','POST',{title:'Bencin',amount:'49,99',kind:'EXPENSE',status:'PAID',date:'2026-11-06',categoryId:sub.id,memberId:partner.id,notes:'Testni vnos'});assert.equal(tx.amountCents,4999);
await req('/api/transactions','POST',{title:'Napačno',amount:'-3',kind:'EXPENSE',status:'PAID',date:'2026-11-06',categoryId:sub.id,memberId:primary.id},400);
await req('/api/categories/'+cat.id,'PATCH',{name:'Avto',kind:'EXPENSE',color:'#638db4',budget:'250',parentId:sub.id},400);
const folder=await req('/api/folders','POST',{name:'Gradbeno dovoljenje',parentId:data.folders[0].id});
const form=new FormData();form.set('title','Testno dovoljenje');form.set('folderId',folder.id);form.set('transactionId',tx.id);form.set('file',new Blob(['%PDF-1.7\n%Testni dokument\n%%EOF'],{type:'application/pdf'}),'test.pdf');
const doc=await req('/api/documents','POST',form);const bytes=await req('/api/documents/'+doc.id);assert.ok(bytes.startsWith('%PDF-'));
const recurring=await req('/api/recurring','POST',{title:'Leasing',amount:'250',kind:'EXPENSE',categoryId:cat.id,frequency:'MONTHLY',nextDue:'2026-01-31',memberId:primary.id});
await req('/api/pay/'+recurring.id,'POST',{amount:'250',date:'2026-11-06',due:'2026-01-31'});
await req('/api/pay/'+recurring.id,'POST',{amount:'250',date:'2026-11-06',due:'2026-01-31'},409);
const after=await req('/api/data');assert.equal(after.recurring[0].nextDue.slice(0,10),'2026-02-28');
await req('/api/transactions','POST',{title:'Napačen član',amount:'1',kind:'EXPENSE',status:'PAID',date:'2026-11-06',categoryId:sub.id,payer:'Poljubno ime'},400);
await req('/api/members/'+primary.id,'PATCH',{archived:true},409);
const variable=await req('/api/recurring','POST',{title:'Plača',amount:'',kind:'INCOME',categoryId:data.categories.find(c=>c.kind==='INCOME').id,memberId:partner.id,frequency:'MONTHLY',nextDue:'2026-11-15',amountMode:'VARIABLE',totalOccurrences:'2'});
await req('/api/pay/'+variable.id,'POST',{amount:'1800,50',date:'2026-11-15',due:'2026-11-15'});
await req('/api/pay/'+variable.id,'POST',{amount:'1900,10',date:'2026-12-15',due:'2026-12-15'});
const finished=await db.recurring.findUnique({where:{id:variable.id}});assert.equal(finished.completedOccurrences,2);assert.equal(finished.active,false);assert.equal(finished.finished,true);assert.equal(finished.amountCents,190010);
await req('/api/pay/'+variable.id,'POST',{amount:'1800',date:'2027-01-15',due:'2027-01-15'},409);
const once=await req('/api/recurring','POST',{title:'Enkratno',amount:'10',kind:'EXPENSE',categoryId:cat.id,memberId:partner.id,frequency:'ONCE',nextDue:'2026-11-20'});
await req('/api/skip/'+once.id,'POST',{due:'2026-11-20'});assert.equal((await db.recurring.findUnique({where:{id:once.id}})).finished,true);
await req('/api/members/'+partner.id,'PATCH',{archived:true});
await req('/api/transactions','POST',{title:'Arhiviran član',amount:'1',kind:'EXPENSE',status:'PAID',date:'2026-11-06',categoryId:sub.id,memberId:partner.id},400);
await req('/api/members/'+partner.id,'PATCH',{archived:false});
assert.equal((await db.householdMember.findUnique({where:{id:partner.id}})).color,'#638db4');
const bounded=await req('/api/recurring','POST',{title:'Kratka predloga',amount:'10',kind:'EXPENSE',categoryId:cat.id,memberId:partner.id,frequency:'MONTHLY',nextDue:'2026-11-20',endDate:'2026-11-30'});
await req('/api/recurring/'+bounded.id+'/state','PATCH',{active:false});
await req('/api/pay/'+bounded.id,'POST',{amount:'10',date:'2026-11-20',due:'2026-11-20'},409);
await req('/api/recurring/'+bounded.id+'/state','PATCH',{active:true});
await req('/api/pay/'+bounded.id,'POST',{amount:'10',date:'2026-11-20',due:'2026-11-20'});
assert.equal((await db.recurring.findUnique({where:{id:bounded.id}})).finished,true);
const csv=await req('/api/export');assert.ok(csv.includes('49,99'));assert.ok(csv.includes('Bencin'));

// Verify that every object lookup is scoped to the household, including documents.
const secondJar=new Map();await req('/api/register','POST',{household:'Drugi dom',name:'Drugi',email:'second@example.test',password:'DomoraSecondOnly123!'},201,secondJar);
const second=await db.user.findUnique({where:{email:'second@example.test'}});const other={id:second.householdId};
const otherMember=await db.householdMember.findFirst({where:{householdId:other.id}});
await req('/api/transactions','POST',{title:'Tuji član',amount:'1',kind:'EXPENSE',status:'PAID',date:'2026-11-06',categoryId:sub.id,memberId:otherMember.id},400);
const otherCategory=await db.category.create({data:{householdId:other.id,name:'Private category'}});
await req('/api/categories/'+otherCategory.id,'DELETE',undefined,404);
const otherFolder=await db.folder.create({data:{householdId:other.id,name:'Private folder'}});
const otherDoc=await db.document.create({data:{householdId:other.id,folderId:otherFolder.id,title:'Private',originalName:'private.pdf',storageKey:'not-a-real-file',mime:'application/pdf',size:10}});
await req('/api/documents/'+otherDoc.id,'GET',undefined,404);
await req('/api/auth/two-factor/disable','POST',{},403);
const bad=new NextRequest(base+'/api/transactions',{method:'POST',headers:{Origin:'https://untrusted.example'},body:'{}'});
const badResponse=await appRoutes.POST(bad,{params:Promise.resolve({path:['transactions']})});assert.equal(badResponse.status,403);
await req('/api/categories/'+cat.id,'DELETE',undefined,409);
const malicious=new FormData();malicious.set('title','Bad');malicious.set('folderId',folder.id);malicious.set('file',new Blob(['<script>alert(1)</script>'],{type:'application/pdf'}),'fake.pdf');await req('/api/documents','POST',malicious,400);
await req('/api/auth/change-password','POST',{currentPassword:'DomoraTestOnly123!',newPassword:'DomoraChangedOnly123!',revokeOtherSessions:true});
await req('/api/auth/request-password-reset','POST',{email:'test@example.test',redirectTo:'/reset-password'});
const rawReset=mails.at(-1).replace(/=\r?\n/g,'').replace(/=([0-9A-F]{2})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16)));
const resetLink=rawReset.match(/http:\/\/localhost:4387\/api\/auth\/reset-password\/[^\s<"]+/)[0];
const redirect=await authRoutes.GET(new NextRequest(resetLink));
assert.ok([302,303].includes(redirect.status));
const location=new URL(redirect.headers.get('location'));
assert.equal(location.pathname,'/reset-password');
const resetToken=location.searchParams.get('token');assert.ok(resetToken);
await req('/api/auth/reset-password','POST',{token:resetToken,newPassword:'DomoraResetOnly123!'});
await req('/api/data','GET',undefined,401);
const fresh=new Map();const resetLogin=await req('/api/auth/sign-in/email','POST',{email:'test@example.test',password:'DomoraResetOnly123!'},200,fresh);
assert.equal(resetLogin.twoFactorRedirect,true);
console.log('PASS: normal registration, isolated households, name-only family, required member choice, variable/finite/one-off schedules, archive safety, MFA, document privacy, CSRF and password recovery');
}finally{
  await db.$disconnect();
  await new Promise(r=>smtp.close(r));
  await server.stop();await engine.close();
  await rm(dir,{recursive:true,force:true});
}

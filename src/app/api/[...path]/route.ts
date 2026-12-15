import { safeFilename, completeUpload } from '@/lib/domain';
import { NextRequest, NextResponse } from 'next/server';
import { Client } from 'pg';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile, readFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { auth, provisioning } from '@/lib/auth';
import { assertOrigin, audit, currentUser, HttpError, limit } from '@/lib/security';
import { categorySchema, csvCell, dateValue, fileType, folderDescendants, nextOccurrence, recurringSchema, memberSchema, recurrenceFinished, text, transactionSchema } from '@/lib/domain';
import { seedHousehold } from '@/lib/defaults';
import { smtpConfigured } from '@/lib/mail';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const uploadRoot=()=>path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR||'uploads');
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}});
async function boundedBody(req:NextRequest,max:number){
  if(Number(req.headers.get('content-length')||0)>max)throw new HttpError(413,'Datoteka ali zahteva je prevelika.');
  const reader=req.body?.getReader(); if(!reader)return Buffer.alloc(0);
  const chunks:Uint8Array[]=[];let size=0;
  try{while(true){const v=await reader.read();if(v.done)break;size+=v.value.length;if(size>max){await reader.cancel();throw new HttpError(413,'Datoteka ali zahteva je prevelika.');}chunks.push(v.value);}}finally{reader.releaseLock();}
  return Buffer.concat(chunks);
}
async function body(req:NextRequest){try{return JSON.parse((await boundedBody(req,32000)).toString());}catch(e){if(e instanceof HttpError)throw e;throw new HttpError(400,'Neveljavna zahteva.');}}
const accountSchema=z.object({name:text.max(80),email:z.email().max(200).transform(v=>v.toLowerCase()),password:z.string().min(12).max(128),household:text});
async function createUser(data:z.infer<typeof accountSchema>,householdId:string,role:string){
  const result=await provisioning.run({householdId,role},()=>auth.api.signUpEmail({body:{email:data.email,password:data.password,name:data.name}}));
  await db.session.deleteMany({where:{userId:result.user.id}});
  return result.user.id;
}
async function handle(req:NextRequest,ctx:{params:Promise<{path:string[]}>}){
  let writeLock:Client|undefined;
  try{
    assertOrigin(req);
    if(!['GET','HEAD','OPTIONS'].includes(req.method)){
      writeLock=new Client({connectionString:process.env.DATABASE_URL});await writeLock.connect();
      await writeLock.query('SELECT pg_advisory_lock_shared(43874388)');
    }
    const segments=(await ctx.params).path; const [resource,id,action]=segments;
    const method=req.method;
    if(resource==='health'&&method==='GET'){await db.$queryRaw`SELECT 1`;return json({ok:true});}
    if(resource==='setup'&&method==='GET')return json({registrationOpen:true,smtpConfigured:smtpConfigured()});
    if(resource==='register'&&method==='POST'){
      await limit('register',3);
      const input=accountSchema.parse(await body(req));
      if(await db.user.findUnique({where:{email:input.email}}))throw new HttpError(409,'Račun s tem e-poštnim naslovom že obstaja. Prijavi se ali ponastavi geslo.');
      if(!smtpConfigured())throw new HttpError(400,'Pošiljanje e-pošte še ni nastavljeno. Najprej izpolni SMTP nastavitve.');
      const home=await db.household.create({data:{name:input.household}});
      try{
        await seedHousehold(home.id);
        await db.householdMember.create({data:{householdId:home.id,name:input.name,normalizedName:input.name.toLowerCase()}});
        await createUser(input,home.id,'OWNER');
      }catch(e){await db.household.delete({where:{id:home.id}});throw e;}
      return json({ok:true},201);
    }
    const u=await currentUser(req,method!=='GET'); const householdId=u.householdId;
    const scope={householdId}; const record={id,householdId};
    if(method!=='GET')await limit(`write:${u.id}`,90);
    const owner=()=>{if(u.role!=='OWNER')throw new HttpError(403,'To nastavitev lahko spremeni samo lastnik.');};
    const log=async(a:string,t:string)=>audit(householdId,u.id,a,t);
    async function category(categoryId:string,kind:string){const c=await db.category.findFirst({where:{id:categoryId,householdId,kind,archived:false}});if(!c)throw new HttpError(400,'Izberi veljavno postavko ustrezne vrste.');return c;}
    if(resource==='data'&&method==='GET'){
      const [household,categories,transactions,folders,documents,recurring,members,audits]=await Promise.all([
        db.household.findUnique({where:{id:householdId}}),db.category.findMany({where:scope,orderBy:{name:'asc'}}),
        db.transaction.findMany({where:scope,orderBy:[{date:'desc'},{createdAt:'desc'}]}),db.folder.findMany({where:scope,orderBy:{name:'asc'}}),
        db.document.findMany({where:scope,select:{id:true,title:true,originalName:true,mime:true,size:true,notes:true,expiresAt:true,transactionId:true,folderId:true,createdAt:true},orderBy:{createdAt:'desc'}}),
        db.recurring.findMany({where:scope,orderBy:{nextDue:'asc'}}),db.householdMember.findMany({where:scope,orderBy:[{createdAt:'asc'},{id:'asc'}]}),
        db.audit.findMany({where:scope,orderBy:{createdAt:'desc'},take:30})]);
      return json({environment:process.env.DOMORA_ENV==='development'?'development':'production',inboxUrl:process.env.DOMORA_ENV==='development'?process.env.DEV_MAIL_URL:null,user:{id:u.id,name:u.name,email:u.email,role:u.role},household,categories,transactions,folders,documents,recurring,members,audits});
    }
    async function member(memberId:string,allowArchivedId?:string){
      const m=await db.householdMember.findFirst({where:{id:memberId,householdId}});
      if(!m||m.archived&&m.id!==allowArchivedId)throw new HttpError(400,'Izberi aktivnega družinskega člana s seznama.');
      return m;
    }
    if(resource==='transactions'){
      if(method==='POST'||method==='PATCH'){
        const input=transactionSchema.parse(await body(req));await category(input.categoryId,input.kind);
        const old=method==='PATCH'?await db.transaction.findFirstOrThrow({where:record}):null;
        const payer=await member(input.memberId,old?.memberId);
        const {amount,...rest}=input;const data={...rest,amountCents:amount,payer:payer.name};
        const saved=method==='POST'?await db.transaction.create({data:{...data,householdId}}):await db.transaction.update({where:record,data});
        await log(method==='POST'?'Dodan vnos':'Spremenjen vnos',saved.title);return json(saved);
      }
      if(method==='DELETE'){const old=await db.transaction.delete({where:record});await log('Izbrisan vnos',old.title);return json({ok:true});}
    }
    if(resource==='categories'){
      if(method==='POST'||method==='PATCH'){
        const input=categorySchema.parse(await body(req));
        if(input.parentId){await category(input.parentId,input.kind);const all=await db.category.findMany({where:scope});if(id&&folderDescendants(all,id).has(input.parentId))throw new HttpError(400,'Postavke ne moreš premakniti v njeno podpostavko.');}
        if(method==='PATCH'){
          const old=await db.category.findFirstOrThrow({where:record});
          if(old.kind!==input.kind){const used=await db.transaction.count({where:{categoryId:id}})+await db.recurring.count({where:{categoryId:id}})+await db.category.count({where:{parentId:id}});if(used)throw new HttpError(409,'Vrste uporabljene postavke ni mogoče spremeniti.');}
        }
        const {budget,...rest}=input;const data={...rest,budgetCents:budget};
        const saved=method==='POST'?await db.category.create({data:{...data,householdId}}):await db.category.update({where:record,data});await log('Urejene postavke',saved.name);return json(saved);
      }
      if(method==='DELETE'){const old=await db.category.delete({where:record});await log('Izbrisana postavka',old.name);return json({ok:true});}
    }
    if(resource==='folders'){
      if(method==='POST'||method==='PATCH'){
        const input=z.object({name:text,parentId:z.string().nullable().default(null)}).parse(await body(req));
        if(input.parentId){await db.folder.findFirstOrThrow({where:{id:input.parentId,householdId}});const all=await db.folder.findMany({where:scope});if(id&&folderDescendants(all,id).has(input.parentId))throw new HttpError(400,'Mapa ne more biti sama sebi podmapa.');}
        const saved=method==='POST'?await db.folder.create({data:{...input,householdId}}):await db.folder.update({where:record,data:input});await log('Urejene mape',saved.name);return json(saved);
      }
      if(method==='DELETE'){const old=await db.folder.delete({where:record});await log('Izbrisana mapa',old.name);return json({ok:true});}
    }
    if(resource==='documents'){
      if(method==='POST'){
        await limit(`upload:${u.id}`,15);
        const buffer=await boundedBody(req,21*1024*1024);
        const form=await new Request(req.url,{method:'POST',headers:{'Content-Type':req.headers.get('content-type')||''},body:buffer}).formData();
        const input=z.object({title:text,folderId:z.string().min(1),notes:z.string().max(3000).default(''),transactionId:z.string().nullable(),expiresAt:z.string().nullable()}).parse({title:form.get('title'),folderId:form.get('folderId'),notes:form.get('notes')||'',transactionId:form.get('transactionId')||null,expiresAt:form.get('expiresAt')||null});
        await db.folder.findFirstOrThrow({where:{id:input.folderId,householdId}});
        if(input.transactionId)await db.transaction.findFirstOrThrow({where:{id:input.transactionId,householdId}});
        const file=form.get('file');if(!(file instanceof File)||!file.size||file.size>20*1024*1024)throw new HttpError(400,'Izberi PDF ali sliko do 20 MB.');
        const bytes=Buffer.from(await file.arrayBuffer());const mime=fileType(bytes);if(!mime||!completeUpload(bytes,mime))throw new HttpError(400,'Podprti so PDF, JPG, PNG in WebP.');
        const storageKey=randomUUID();await mkdir(uploadRoot(),{recursive:true,mode:0o700});
        await writeFile(path.join(/*turbopackIgnore: true*/ uploadRoot(),storageKey),bytes,{flag:'wx',mode:0o600});
        let documentSaved=false;
        try{
          const saved=await db.document.create({data:{...input,expiresAt:input.expiresAt?dateValue.parse(input.expiresAt):null,householdId,storageKey,mime,size:file.size,originalName:safeFilename(file.name,mime)}});
          documentSaved=true;
          await log('Dodan dokument',saved.title);return json({id:saved.id});
        }catch(e){if(!documentSaved)await unlink(path.join(/*turbopackIgnore: true*/ uploadRoot(),storageKey)).catch(()=>{});throw e;}
      }
      if(method==='GET'&&id){
        const doc=await db.document.findFirstOrThrow({where:record});
        if(!/^[a-f0-9-]{36}$/i.test(doc.storageKey))throw new HttpError(404,'Datoteka ni na voljo.');
        const bytes=await readFile(path.join(/*turbopackIgnore: true*/ uploadRoot(),doc.storageKey));
        await log('Prenesen dokument',doc.title);
        return new NextResponse(bytes,{headers:{'Content-Type':doc.mime,'Content-Disposition':`attachment; filename="dokument"; filename*=UTF-8''${encodeURIComponent(safeFilename(doc.originalName,doc.mime)).replaceAll("'",'%27')}`,'Content-Length':String(bytes.length),'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
      }
      if(method==='PATCH'){
        const input=z.object({title:text,folderId:z.string(),notes:z.string().max(3000),expiresAt:z.string().nullable(),transactionId:z.string().nullable()}).parse(await body(req));
        await db.folder.findFirstOrThrow({where:{id:input.folderId,householdId}});if(input.transactionId)await db.transaction.findFirstOrThrow({where:{id:input.transactionId,householdId}});
        const saved=await db.document.update({where:record,data:{...input,expiresAt:input.expiresAt?dateValue.parse(input.expiresAt):null}});await log('Spremenjen dokument',saved.title);return json({ok:true});
      }
      if(method==='DELETE'){
        const old=await db.document.delete({where:record});if(/^[a-f0-9-]{36}$/i.test(old.storageKey))await unlink(path.join(/*turbopackIgnore: true*/ uploadRoot(),old.storageKey)).catch(()=>{});await log('Izbrisan dokument',old.title);return json({ok:true});
      }
    }
    if(resource==='recurring'){
      if(method==='PATCH'&&action==='state'){
        const input=z.object({active:z.boolean()}).parse(await body(req));
        const r=await db.recurring.findFirstOrThrow({where:record});
        if(input.active){if(recurrenceFinished(r))throw new HttpError(409,'Obdobje je zaključeno. Najprej popravi omejitev obrokov ali končni datum.');await member(r.memberId);}
        await db.recurring.update({where:record,data:{active:input.active,finished:recurrenceFinished(r)}});await log(input.active?'Nadaljevana predloga':'Začasno ustavljena predloga',r.title);return json({ok:true});
      }
      if(method==='POST'||method==='PATCH'){
        const input=recurringSchema.parse(await body(req));await category(input.categoryId,input.kind);
        const old=method==='PATCH'?await db.recurring.findFirstOrThrow({where:record}):null;
        const payer=await member(input.memberId,old?.memberId);
        const {amount,...rest}=input;const completedOccurrences=old?.completedOccurrences||0;
        if(input.totalOccurrences!==null&&input.totalOccurrences<completedOccurrences)throw new HttpError(400,'Skupno število obrokov ne sme biti manjše od že zabeleženih.');
        if(!old&&input.endDate&&input.endDate<input.nextDue)throw new HttpError(400,'Končni datum ne sme biti pred prvim rokom.');
        const finished=recurrenceFinished({...input,completedOccurrences});
        const data={...rest,payer:payer.name,finished,active:finished?false:old?.active??true,anchorDay:old&&old.nextDue.getTime()===input.nextDue.getTime()?old.anchorDay:input.nextDue.getUTCDate()};
        const saved=old?await db.recurring.update({where:record,data}):await db.recurring.create({data:{...data,householdId}});await log('Urejena predloga obveznosti',saved.title);return json(saved);
      }
      if(method==='DELETE'){const old=await db.recurring.delete({where:record});await log('Izbrisana predloga obveznosti',old.title);return json({ok:true});}
    }
    if((resource==='pay'||resource==='skip')&&method==='POST'){
      const payload=await body(req);
      const payment=resource==='pay'?z.object({date:dateValue,amount:transactionSchema.shape.amount,due:dateValue}).parse(payload):null;
      const inputDue=payment?.due??z.object({due:dateValue}).parse(payload).due;
      const result=await db.$transaction(async tx=>{
        const r=await tx.recurring.findFirstOrThrow({where:record});
        if(!r.active||r.finished||r.nextDue.getTime()!==inputDue.getTime())throw new HttpError(409,'Rok je že obdelan ali je predloga ustavljena. Osveži pregled.');
        const payer=await tx.householdMember.findFirst({where:{id:r.memberId,householdId,archived:false}});
        if(!payer)throw new HttpError(409,'Najprej dodeli predlogo aktivnemu družinskemu članu.');
        const completedOccurrences=r.completedOccurrences+(resource==='pay'?1:0);
        const nextDue=r.frequency==='ONCE'?r.nextDue:nextOccurrence(r.nextDue,r.frequency,r.anchorDay);
        const finished=r.frequency==='ONCE'||recurrenceFinished({...r,nextDue,completedOccurrences});
        const advance=await tx.recurring.updateMany({where:{...record,nextDue:r.nextDue,active:true,completedOccurrences:r.completedOccurrences},data:{nextDue,completedOccurrences,finished,active:!finished,...(payment&&r.amountMode==='VARIABLE'?{amountCents:payment.amount}:{})}});
        if(advance.count!==1)throw new HttpError(409,'Rok je že obdelan.');
        if(resource==='skip')return {title:r.title};
        if(!payment)throw new HttpError(400,'Preveri znesek in datum.');
        return tx.transaction.create({data:{householdId,title:r.title,amountCents:payment.amount,kind:r.kind,status:'PAID',date:payment.date,categoryId:r.categoryId,memberId:r.memberId,payer:r.payer,recurringId:r.id,occurrence:r.nextDue}});
      });await log(resource==='skip'?'Preskočen rok':'Zabeležena obveznost',result.title);return json(result);
    }
    if(resource==='members'){
      if(method==='POST'){
        const input=memberSchema.parse(await body(req));
        const saved=await db.householdMember.create({data:{...input,householdId,normalizedName:input.name.toLowerCase()}});await log('Dodan družinski član',saved.name);return json(saved,201);
      }
      if(method==='PATCH'){
        const input=z.object({name:memberSchema.shape.name.optional(),color:z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),archived:z.boolean().optional()}).parse(await body(req));
        const saved=await db.$transaction(async tx=>{
          await tx.$queryRaw`SELECT id FROM "Household" WHERE id=${householdId} FOR UPDATE`;
          const old=await tx.householdMember.findFirstOrThrow({where:record});
          if(input.archived&&!old.archived){
            if(await tx.householdMember.count({where:{householdId,archived:false}})<=1)throw new HttpError(409,'Ohraniti moraš vsaj enega aktivnega člana.');
            if(await tx.recurring.count({where:{householdId,memberId:id,active:true}})>0)throw new HttpError(409,'Član ima aktivne predloge. Najprej jih ustavi, zaključi ali dodeli drugemu članu.');
          }
          return tx.householdMember.update({where:record,data:{...input,...(input.name?{normalizedName:input.name.toLowerCase()}:{})}});
        });await log(saved.archived?'Arhiviran družinski član':'Urejen družinski član',saved.name);return json(saved);
      }
    }
    if(resource==='household'&&method==='PATCH'){owner();const input=z.object({name:text}).parse(await body(req));await db.household.update({where:{id:householdId},data:input});await log('Preimenovano gospodinjstvo',input.name);return json({ok:true});}
    if(resource==='export'&&method==='GET'){
      await limit('export:'+u.id,10);
      const rows=await db.transaction.findMany({where:scope,include:{category:true,member:true},orderBy:{date:'asc'}});
      const csv='\ufeff'+[['Datum','Naziv','Vrsta','Status','Znesek EUR','Postavka','Družinski član','Opomba'],...rows.map(t=>[t.date.toISOString().slice(0,10),t.title,t.kind==='INCOME'?'Prihodek':'Odhodek',t.status==='PAID'?(t.kind==='INCOME'?'Prejeto':'Plačano'):'Predvideno',(t.amountCents/100).toFixed(2).replace('.',','),t.category.name,t.member.name,t.notes])].map(r=>r.map(csvCell).join(';')).join('\r\n');
      return new NextResponse(csv,{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="domora-transakcije.csv"','Cache-Control':'no-store'}});
    }
    throw new HttpError(404,'Ni najdeno.');
  }catch(e){
    if(e instanceof HttpError)return json({error:e.message},e.status);
    if(e instanceof z.ZodError)return json({error:e.issues[0]?.message||'Preveri vnesene podatke.'},400);
    if(e instanceof Prisma.PrismaClientKnownRequestError){if(e.code==='P2025')return json({error:'Zapis ne obstaja ali nimaš dostopa.'},404);if(e.code==='P2002')return json({error:'Tak zapis že obstaja.'},409);if(e.code==='P2003')return json({error:'Postavka ali mapa je v uporabi. Najprej premakni ali odstrani povezane vnose.'},409);}
    console.error('Domora API:',e instanceof Error?e.name:'unknown');
    return json({error:'Operacija ni uspela. Preveri podatke oziroma dnevnike aplikacije.'},500);
  }finally{if(writeLock){await writeLock.query('SELECT pg_advisory_unlock_shared(43874388)').catch(()=>{});await writeLock.end().catch(()=>{});}}
}
export const GET=handle;export const POST=handle;export const PATCH=handle;export const DELETE=handle;

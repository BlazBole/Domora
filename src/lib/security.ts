import { timingSafeEqual, createHash } from 'node:crypto';
import { NextRequest } from 'next/server';
import { auth } from './auth';
import { db } from './db';
export class HttpError extends Error { constructor(public status:number,message:string){super(message);} }
export function assertOrigin(req:NextRequest){
  const site=req.headers.get('sec-fetch-site');
  const callback=req.method==='GET'&&req.nextUrl.pathname.startsWith('/api/auth/reset-password/');
  if(!callback && (site==='cross-site'||site==='same-site'))throw new HttpError(403,'Odpri Domoro na njenem naslovu.');
  if(!['GET','HEAD','OPTIONS'].includes(req.method)&&req.headers.get('origin')!==new URL(process.env.APP_URL||'http://localhost:4387').origin)throw new HttpError(403,'Zahteva ni dovoljena. Osveži stran.');
}
export function secretMatches(a:string,b:string){return !!b&&timingSafeEqual(createHash('sha256').update(a).digest(),createHash('sha256').update(b).digest());}
export async function limit(key:string,max=20,window=60){
  const bucket=Math.floor(Date.now()/(window*1000));
  const row=await db.appLimit.upsert({where:{key:`${key}:${bucket}`},create:{key:`${key}:${bucket}`,expiresAt:new Date((bucket+1)*window*1000)},update:{count:{increment:1}}});
  if(row.count>max)throw new HttpError(429,'Preveč poskusov. Počakaj minuto.');
}
export async function currentUser(req:NextRequest,write=false){
  const session=await auth.api.getSession({headers:req.headers});
  if(!session)throw new HttpError(401,'Prijava je potekla. Ponovno se prijavi.');
  const u=await db.user.findUnique({where:{id:session.user.id}});
  if(!u)throw new HttpError(401,'Ponovno se prijavi.');
  if(write&&u.role==='VIEWER')throw new HttpError(403,'Za ta račun je dovoljen samo ogled.');
  return u;
}
export async function audit(householdId:string,actorId:string,action:string,target:string){ await db.audit.create({data:{householdId,actorId,action,target}}); }

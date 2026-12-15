import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { assertOrigin, HttpError } from '@/lib/security';
import { mailDelivery } from '@/lib/mail';
export const runtime='nodejs';
const allowed=new Set(['sign-in/email','two-factor/send-otp','two-factor/verify-otp','get-session','sign-out','request-password-reset','reset-password','change-password','update-user','list-sessions','revoke-session','revoke-other-sessions']);
async function handle(req:NextRequest){
  try{
    assertOrigin(req);
    const path=req.nextUrl.pathname.replace('/api/auth/','');
    const resetCallback=req.method==='GET'&&/^reset-password\/[A-Za-z0-9_-]{16,128}$/.test(path);
    if(!allowed.has(path)&&!resetCallback)return NextResponse.json({message:'Ta operacija ni na voljo.'},{status:403});
    if(req.method==='POST'){
      if(Number(req.headers.get('content-length')||0)>10000)throw new HttpError(413,'Zahteva je prevelika.');
      const reader=req.body?.getReader();const chunks:Uint8Array[]=[];let size=0;
      if(reader){try{while(true){const v=await reader.read();if(v.done)break;size+=v.value.length;if(size>10000){await reader.cancel();throw new HttpError(413,'Zahteva je prevelika.');}chunks.push(v.value);}}finally{reader.releaseLock();}}
      let value:Record<string,unknown>={};try{value=size?JSON.parse(Buffer.concat(chunks).toString()):{};if(!value||typeof value!=='object'||Array.isArray(value))throw new Error();}catch{throw new HttpError(400,'Neveljavna zahteva.');}
      if(path.startsWith('two-factor/'))value.trustDevice=false;
      if(path==='change-password')value.revokeOtherSessions=true;
      if(path==='update-user'){
        if(typeof value.name!=='string'||!value.name.trim()||value.name.trim().length>80)throw new HttpError(400,'Vnesi ime do 80 znakov.');
        value={name:value.name.trim()};
      }
      if(path==='request-password-reset')value.redirectTo='/reset-password';
      const h=new Headers(req.headers);h.delete('content-length');h.set('content-type','application/json');
      req=new NextRequest(req.url,{method:'POST',headers:h,body:JSON.stringify(value)});
    }
    const state={failed:false};
    const response=await mailDelivery.run(state,()=>auth.handler(req));
    if(state.failed&&path==='two-factor/send-otp')return NextResponse.json({message:'Kode ni mogoče poslati. Preveri SMTP nastavitve ali poskusi pozneje.'},{status:503});
    return response;
  }catch(e){return NextResponse.json({message:e instanceof HttpError?e.message:'Prijava trenutno ni uspela. Preveri nastavitve e-pošte in poskusi ponovno.'},{status:e instanceof HttpError?e.status:500});}
}
export const GET=handle;export const POST=handle;

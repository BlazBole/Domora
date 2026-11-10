import { AsyncLocalStorage } from 'node:async_hooks';
import nodemailer from 'nodemailer';
export const mailDelivery=new AsyncLocalStorage<{failed:boolean}>();
export function smtpConfigured(){ return !!(process.env.SMTP_HOST && process.env.MAIL_FROM); }
export async function sendMail(to:string,subject:string,text:string,html?:string){
  try{
    if(!smtpConfigured()) throw new Error('SMTP ni nastavljen. Izpolni SMTP_HOST in MAIL_FROM v .env.');
    const transport=nodemailer.createTransport({host:process.env.SMTP_HOST,port:Number(process.env.SMTP_PORT||587),secure:process.env.SMTP_SECURE==='true',requireTLS:process.env.SMTP_REQUIRE_TLS!=='false',auth:process.env.SMTP_USER?{user:process.env.SMTP_USER,pass:process.env.SMTP_PASSWORD}:undefined,connectionTimeout:10000,socketTimeout:15000,disableFileAccess:true,disableUrlAccess:true});
    await transport.sendMail({from:process.env.MAIL_FROM,to,subject,text,html});
  }catch(e){const state=mailDelivery.getStore();if(state)state.failed=true;throw e;}
}

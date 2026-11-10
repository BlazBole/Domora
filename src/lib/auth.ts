import { AsyncLocalStorage } from 'node:async_hooks';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { twoFactor } from 'better-auth/plugins';
import { db } from './db';
import { sendMail } from './mail';
import { authEmail } from './email-template';
export const provisioning = new AsyncLocalStorage<{householdId:string;role:string}>();
export const auth = betterAuth({
  appName:process.env.DOMORA_ENV==='development'?'Domora razvoj':'Domora',
  baseURL:process.env.APP_URL || 'http://localhost:4387',
  secret:process.env.BETTER_AUTH_SECRET,
  trustedOrigins:[process.env.APP_URL || 'http://localhost:4387'],
  database:prismaAdapter(db,{provider:'postgresql'}),
  emailAndPassword:{enabled:true,minPasswordLength:12,maxPasswordLength:128,revokeSessionsOnPasswordReset:true,
    sendResetPassword:async({user,url})=>{const m=authEmail({kind:'reset',name:user.name,url});await sendMail(user.email,'Domora · ponastavitev gesla',m.text,m.html);},
  },
  user:{additionalFields:{householdId:{type:'string',required:false,input:false},role:{type:'string',required:true,defaultValue:'MEMBER',input:false}}},
  databaseHooks:{user:{create:{before:async(user)=>{
    const scope=provisioning.getStore();
    if(!scope) throw new Error('Račun ustvari prek registracijskega obrazca.');
    return {data:{...user,householdId:scope.householdId,role:scope.role,twoFactorEnabled:true}};
  }}}},
  session:{expiresIn:60*60*12,updateAge:60*60,cookieCache:{enabled:false}},
  rateLimit:{enabled:true,storage:'database',window:60,max:60,customRules:{'/sign-in/email':{window:60,max:5},'/two-factor/send-otp':{window:60,max:2},'/two-factor/verify-otp':{window:60,max:5},'/request-password-reset':{window:60,max:3}}},
  advanced:{useSecureCookies:(process.env.APP_URL||'').startsWith('https://'),cookiePrefix:process.env.DOMORA_ENV==='development'?'domora-dev':'domora',database:{generateId:()=>crypto.randomUUID()}},
  plugins:[twoFactor({issuer:'Domora',totpOptions:{disable:true},otpOptions:{digits:6,period:5,allowedAttempts:5,storeOTP:'hashed',sendOTP:async({user,otp})=>{const m=authEmail({kind:'otp',name:user.name,code:otp});await sendMail(user.email,'Domora · tvoja prijavna koda',m.text,m.html);}}})],
});

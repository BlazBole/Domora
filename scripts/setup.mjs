import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { parseEnv } from 'node:util';
import net from 'node:net';
import path from 'node:path';
import { instances } from './instance.mjs';
const args=process.argv.slice(2);const value=k=>{const i=args.indexOf(k);return i>=0?args[i+1]:undefined;};
const mode=value('--env')||'prod';const selected=instances[mode];if(!selected)throw new Error('--env mora biti prod ali razvoj.');
const free=port=>new Promise(resolve=>{const s=net.createServer();s.once('error',()=>resolve(false));s.listen(port,'127.0.0.1',()=>s.close(()=>resolve(true)));});
const reserved=new Set([3000,3001,3002,...(value('--reserved')||'').split(',').map(Number)]);
async function port(start){for(let p=start;p<start+30;p++)if(!reserved.has(p)&&await free(p)){reserved.add(p);return p;}throw new Error('Ni prostega porta.');}
let env;
if(existsSync('.env')){
 env=parseEnv(readFileSync('.env','utf8'));
 if(env.DOMORA_ENV&&env.DOMORA_ENV!==selected.environment)throw new Error('Obstoječa .env pripada drugemu okolju. Ne kopiraj produkcijske .env v razvoj.');
 if(!env.DOMORA_ENV&&mode==='razvoj')throw new Error('Razvojna mapa vsebuje staro .env. Ne uporabljaj produkcijskih skrivnosti v razvoju.');
 if(!env.DOMORA_ENV){writeFileSync('.env',readFileSync('.env','utf8').replace(/\s*$/,'')+'\nDOMORA_ENV=production\n',{mode:0o600});env.DOMORA_ENV='production';}
 console.log('.env je ohranjena.');
}else{
 const appPort=await port(mode==='prod'?4387:4388),mailPort=mode==='razvoj'?await port(4389):null,password=randomBytes(32).toString('hex');
 const data=`# Zasebna konfiguracija. Ne dodajaj v Git.\nDOMORA_ENV=${selected.environment}\nAPP_PORT=${appPort}\nAPP_URL=http://localhost:${appPort}\nBIND_ADDRESS=127.0.0.1\nPOSTGRES_PASSWORD=${password}\nDATABASE_URL=postgresql://${mode==='prod'?'domora':'domora_dev'}:${password}@database:5432/${mode==='prod'?'domora':'domora_dev'}\nBETTER_AUTH_SECRET=${randomBytes(48).toString('hex')}\n`;
 const mail=mode==='prod'?`SMTP_HOST=\nSMTP_PORT=587\nSMTP_SECURE=false\nSMTP_REQUIRE_TLS=true\nSMTP_USER=\nSMTP_PASSWORD=\nMAIL_FROM="Domora <noreply@tvoja-domena.si>"\n`:`MAILPIT_PORT=${mailPort}\nDEV_MAIL_URL=http://localhost:${mailPort}\nSMTP_HOST=mailpit\nSMTP_PORT=1025\nSMTP_SECURE=false\nSMTP_REQUIRE_TLS=false\nSMTP_USER=\nSMTP_PASSWORD=\nMAIL_FROM="Domora razvoj <test@domora.local>"\n`;
 writeFileSync('.env',data+mail,{mode:0o600});env=parseEnv(data+mail);
}
if(!env.POSTGRES_PASSWORD||!env.BETTER_AUTH_SECRET)throw new Error('Obstoječa .env nima vseh skrivnosti. Ne generiraj jih znova za obstoječo bazo.');
writeFileSync('.domora-instance.json',JSON.stringify({environment:selected.environment,project:selected.project},null,2)+'\n');
if(mode==='prod')mkdirSync(path.resolve('..','backups','domora-live'),{recursive:true});
console.log(`${mode}: ${env.APP_URL}`);if(mode==='razvoj')console.log(`Testna pošta: ${env.DEV_MAIL_URL}`);

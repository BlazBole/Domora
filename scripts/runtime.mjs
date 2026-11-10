import { resolveInstance,compose } from './instance.mjs';
const [mode,action]=process.argv.slice(2);const i=resolveInstance(mode);
if(mode==='razvoj'){
 if(action==='start'){compose(i,['up','-d','--build','--wait','--wait-timeout','300']);console.log(`Domora razvoj: ${i.env.APP_URL}\nTestna pošta: ${i.env.DEV_MAIL_URL}`);}
 else if(action==='stop')compose(i,['stop']);
 else if(action==='migrate'){
  const j=process.argv.indexOf('--name'),name=j>=0?process.argv[j+1]:null;
  if(!name||!/^[A-Za-z0-9_-]{1,64}$/.test(name))throw new Error('Uporabi: node scripts/runtime.mjs razvoj migrate --name opis_spremembe');
  compose(i,['up','-d','--wait','database']);compose(i,['build','migration']);compose(i,['run','--rm','migration','npx','prisma','migrate','dev','--name',name]);
  compose(i,['up','-d','--build','--force-recreate','--wait','--wait-timeout','300','app']);
 }
 else if(action==='check'){compose(i,['build','check']);compose(i,['run','--rm','--no-deps','check']);}
 else throw new Error('Razvoj podpira start, stop, check ali migrate --name IME.');
}else{
 if(action==='stop')compose(i,['stop']);
 else if(action==='backup'){compose(i,['build','backup']);compose(i,['run','--rm','--no-deps','backup','--once']);}
 else if(action==='start'){compose(i,['up','-d','--build','--wait','--wait-timeout','300']);console.log('Domora: '+i.env.APP_URL);}
 else if(action==='deploy'){
  compose(i,['up','-d','--wait','database']);compose(i,['stop','app','backup']);compose(i,['build','backup']);
  compose(i,['run','--rm','--no-deps','backup','--once']);compose(i,['build','app']);compose(i,['run','--rm','migrate']);compose(i,['up','-d','--wait','--wait-timeout','300','app','backup']);
 }else if(action==='reset'){
  if(!process.argv.includes('--confirm'))throw new Error('Za zahtevano čiščenje produkcije uporabi: node scripts/runtime.mjs prod reset --confirm');
  compose(i,['up','-d','--wait','database']);compose(i,['stop','app','backup']);compose(i,['build','app','backup']);
  compose(i,['run','--rm','--no-deps','storage-init']);
  compose(i,['run','--rm','--no-deps','backup','--once']);
  compose(i,['run','--rm','migrate']);compose(i,['run','--rm','--no-deps','reset','node','scripts/wipe-prod-data.mjs','--confirm']);
  compose(i,['up','-d','--wait','--wait-timeout','300','app','backup']);console.log('Produkcija je prazna. Registriraj svoj pravi račun. Razvoj in kopije so ohranjeni.');
 }else throw new Error('Produkcija podpira start, stop, backup, deploy ali reset.');
}

import { existsSync,realpathSync,readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { git,run } from './instance.mjs';
export const trackedPaths=['.dockerignore','.env.example','.github','.gitignore','01-PRIPRAVI.bat','02-ZAZENI.bat','03-USTAVI.bat','04-VARNOSTNA-KOPIJA.bat','05-NADGRADI-IZ-1.0.bat','06-PRIPRAVI-OKOLJI.bat','07-ZAZENI-RAZVOJ.bat','08-PREVERI-RAZVOJ.bat','Dockerfile','GIT-MAIN-DEVELOP.md','NADGRADNJA.md','NAVODILA-BACKUPS.md','NAVODILA.md','OKOLJI-IN-GIT.md','README.md','backup','compose.dev.example.yaml','compose.razvoj.yaml','compose.yaml','next.config.ts','package-lock.json','package.json','prisma','prisma.config.ts','public','scripts','src','tests','tsconfig.json'];
export function prepare(root=process.cwd(),target=path.resolve(root,'../Domora')){
 root=realpathSync(root);target=path.resolve(target);
 if(!existsSync(path.join(root,'.git')))git(root,['init','-b','main']);
 const branch=git(root,['branch','--show-current']);
 if(branch!=='main'){
  if(branch==='develop'||!branch)throw new Error('To ni produkcijsko delovno drevo. Pripravo zaženi iz prvotne Domore.');
  let present=true;try{git(root,['show-ref','--verify','refs/heads/main'],{quiet:true});}catch{present=false;}
  if(present)throw new Error('Veja main že obstaja. Pripravo zaženi iz njenega produkcijskega delovnega drevesa.');
  git(root,['switch','-c','main']);
 }
 for(const key of ['user.name','user.email']){try{if(!git(root,['config',key],{quiet:true}))throw new Error();}catch{throw new Error(`Najprej nastavi Git identiteto: git config --global ${key} "TVOJA VREDNOST"`);}}
 git(root,['rm','--cached','--ignore-unmatch','next-env.d.ts']);
 // Stage only source paths; arbitrary local files, .env and runtime data stay out.
 git(root,['add','--',...trackedPaths.filter(p=>existsSync(path.join(root,p)))]);
 const tracked=git(root,['ls-files']);
 const staged=git(root,['diff','--cached','--name-only']);
 if((tracked+'\n'+staged).split('\n').some(f=>f!=='.env.example'&&/(^|\/)\.env(?:\.|$)|(^|\/)(uploads|backups)\//.test(f)))throw new Error('Git vsebuje občutljive datoteke. Odstrani jih iz staginga, preden nadaljuješ.');
 let head=true;try{git(root,['rev-parse','--verify','HEAD'],{quiet:true});}catch{head=false;}
 if(!head||staged)git(root,['commit','-m','Prepare isolated Domora production and development environments']);
 run(process.execPath,[path.join(root,'scripts/setup.mjs'),'--env','prod'],{cwd:root});
 const ports=parseEnv(readFileSync(path.join(root,'.env'),'utf8'));
 let branchExists=true;try{git(root,['show-ref','--verify','refs/heads/develop'],{quiet:true});}catch{branchExists=false;}
 if(!branchExists)git(root,['branch','develop']);
 if(existsSync(target)){
  const commonA=git(root,['rev-parse','--path-format=absolute','--git-common-dir']);
  let commonB;try{commonB=git(target,['rev-parse','--path-format=absolute','--git-common-dir']);}catch{throw new Error('Ciljna mapa že obstaja in ni del tega repozitorija. Ničesar nismo prepisali.');}
  const normal=x=>path.resolve(x).toLowerCase();
  if(normal(commonA)!==normal(commonB)||git(target,['branch','--show-current'])!=='develop')throw new Error('Ciljna mapa ni razvojno delovno drevo tega repozitorija.');
 }else git(root,['worktree','add',target,'develop']);
 if(!existsSync(path.join(target,'scripts/runtime.mjs')))throw new Error('Veja develop še nima nove konfiguracije. Najprej vanjo združi vejo main.');
 run(process.execPath,[path.join(target,'scripts/setup.mjs'),'--env','razvoj','--reserved',ports.APP_PORT],{cwd:target});
 console.log(`Produkcija: ${root} (main)\nRazvoj: ${target} (develop)\nUstvarjeni so ločeni skrivnosti in podatkovni shrambi. GitHub remote poveži po navodilih OKOLJI-IN-GIT.md.`);
 return target;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))prepare();

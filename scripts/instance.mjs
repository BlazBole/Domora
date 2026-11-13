import { readFileSync, existsSync, realpathSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
export const instances={prod:{environment:'production',project:'domora',file:'compose.yaml',branch:'main'},razvoj:{environment:'development',project:'domora-razvoj',file:'compose.razvoj.yaml',branch:'develop'}};
export function resolveInstance(mode,root=process.cwd(),{checkBranch=true}={}){
 const selected=instances[mode];if(!selected)throw new Error('Izberi prod ali razvoj.');
 root=realpathSync(root);
 const file=path.join(root,'.env');if(!existsSync(file))throw new Error('Manjka .env. Najprej pripravi okolje.');
 const env=parseEnv(readFileSync(file,'utf8'));
 if(env.DOMORA_ENV!==selected.environment)throw new Error(`Napačno okolje: ukaz ${mode} ni dovoljen za to .env. Podatkov nismo spreminjali.`);
 const marker=path.join(root,'.domora-instance.json');
 if(!existsSync(marker))throw new Error('Manjka oznaka okolja. Zaženi node scripts/setup.mjs --env '+mode);
 const binding=JSON.parse(readFileSync(marker,'utf8'));
 if(binding.environment!==selected.environment||binding.project!==selected.project)throw new Error('Oznaka okolja se ne ujema.');
 if(checkBranch){const g=spawnSync('git',['branch','--show-current'],{cwd:root,encoding:'utf8'});if(g.status===0&&g.stdout.trim()!==selected.branch)throw new Error(`Ta ukaz zahteva vejo ${selected.branch}. Trenutna veja: ${g.stdout.trim()||'detached'}.`);}
 return {...selected,mode,root,env};
}
export function composeArgs(instance,args){return ['compose','--project-directory',instance.root,'--env-file',path.join(instance.root,'.env'),'-p',instance.project,'-f',path.join(instance.root,instance.file),...args];}
export function run(command,args,options={}){const env={...process.env,...options.env};for(const key of ['COMPOSE_FILE','COMPOSE_PROJECT_NAME','COMPOSE_PROFILES'])delete env[key];const r=spawnSync(command,args,{stdio:'inherit',...options,env});if(r.error)throw r.error;if(r.status!==0)throw new Error(`Ukaz ${command} ni uspel (izhod ${r.status}).`);return r;}
export function compose(instance,args,options={}){return run('docker',composeArgs(instance,args),{cwd:instance.root,...options});}
export function git(root,args,{quiet=false}={}){const r=spawnSync('git',args,{cwd:root,encoding:'utf8',stdio:quiet?'pipe':undefined});if(r.error)throw r.error;if(r.status!==0)throw new Error((r.stderr||'Git ukaz ni uspel.').trim());return r.stdout.trim();}

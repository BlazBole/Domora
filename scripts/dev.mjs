import { spawn } from 'node:child_process';
const args=process.argv.slice(2);const find=(key)=>{const i=args.indexOf(key);return i>=0?args[i+1]:undefined;};
const port=find('--port')||process.env.APP_PORT||'4387';
const host=find('--host')||find('--hostname')||'127.0.0.1';
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--hostname',host,'--port',port,...(args.includes('--webpack')?['--webpack']:[])],{stdio:'inherit',env:process.env});
child.on('exit',c=>process.exit(c??1));process.on('SIGTERM',()=>child.kill('SIGTERM'));process.on('SIGINT',()=>child.kill('SIGINT'));

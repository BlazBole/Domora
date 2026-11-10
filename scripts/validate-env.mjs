const required=['DOMORA_ENV','DATABASE_URL','APP_URL','BETTER_AUTH_SECRET'];
for(const key of required)if(!process.env[key])throw new Error(`Manjka nastavitev ${key}.`);
if(process.env.BETTER_AUTH_SECRET.length<32)throw new Error('BETTER_AUTH_SECRET mora imeti vsaj 32 znakov.');
const url=new URL(process.env.APP_URL);
if(url.protocol!=='https:'&&!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw new Error('Za dostop zunaj lokalnega računalnika uporabi HTTPS v APP_URL.');
if(!/^[a-f0-9]{48,}$/.test(process.env.POSTGRES_PASSWORD||''))throw new Error('POSTGRES_PASSWORD mora biti naključni šestnajstiški niz iz začetne nastavitve.');
if(!process.env.SMTP_HOST||!process.env.MAIL_FROM)console.warn('SMTP še ni nastavljen: izpolni .env pred ustvarjanjem prvega računa.');

if(!['production','development'].includes(process.env.DOMORA_ENV))throw new Error('DOMORA_ENV mora biti production ali development.');

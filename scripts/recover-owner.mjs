import pg from 'pg';
const args=process.argv.slice(2).filter(a=>a!=='--confirm');
const oldEmail=args.length===2?args[0].trim().toLowerCase():null;
const email=(args.length===2?args[1]:args[0])?.trim().toLowerCase();
if(!email||!/^\S+@\S+\.\S+$/.test(email)||email.length>200||!process.argv.includes('--confirm'))throw new Error('Uporaba: docker compose exec app node scripts/recover-owner.mjs STARI-EMAIL NOVI-EMAIL --confirm');
const c=new pg.Client({connectionString:process.env.DATABASE_URL});await c.connect();
try{await c.query('BEGIN');const r=oldEmail?await c.query('SELECT id FROM "User" WHERE role=$1 AND email=$2',['OWNER',oldEmail]):await c.query('SELECT id FROM "User" WHERE role=$1',['OWNER']);if(r.rows.length!==1)throw new Error('Navedi stari in novi e-poštni naslov točno določenega računa.');const id=r.rows[0].id;await c.query('UPDATE "User" SET email=$1, "emailVerified"=false, "twoFactorEnabled"=true WHERE id=$2',[email,id]);await c.query('DELETE FROM "Session" WHERE "userId"=$1',[id]);await c.query('DELETE FROM "Verification"');await c.query('COMMIT');console.log('E-poštni naslov računa je spremenjen. MFA ostaja obvezen. Prijavi se ali zahtevaj ponastavitev gesla.');}catch(e){await c.query('ROLLBACK');throw e;}finally{await c.end();}

'use client';
import { useEffect, useState } from 'react';
import { ArrowRight, House, ShieldCheck, Mail, FolderClosed, Wallet, ArrowLeft } from 'lucide-react';
import { authClient } from '@/lib/auth-client';
export default function AuthScreen({mode}:{mode:'login'|'register'|'reset'}){
  const [step,setStep]=useState<'password'|'otp'|'forgot'>('password');
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const ready=true;const [cooldown,setCooldown]=useState(0);
  useEffect(()=>{if(cooldown>0){const timer=setTimeout(()=>setCooldown(cooldown-1),1000);return()=>clearTimeout(timer);}},[cooldown]);
  async function resend(){setBusy(true);setError('');try{const r=await authClient.twoFactor.sendOtp();if(r.error)throw new Error(r.error.message);setCooldown(60);setNotice('Nova koda je poslana na tvoj e-poštni naslov.');}catch(e){setError(e instanceof Error?e.message:'Pošiljanje ni uspelo.');}finally{setBusy(false);}}
  async function submit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();setBusy(true);setError('');setNotice('');const f=new FormData(e.currentTarget),s=(key:string)=>String(f.get(key)||'');
    try{
      if(mode==='register'){
        if(s('password')!==s('confirm'))throw new Error('Gesli se ne ujemata.');
        const r=await fetch('/api/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:s('name'),email:s('email'),password:s('password'),household:s('household')})});const data=await r.json();if(!r.ok)throw new Error(data.error);location.assign('/login?created=1');return;
      }
      if(mode==='reset'){
        const token=new URLSearchParams(location.search).get('token');if(!token)throw new Error('Povezava ni veljavna. Na prijavi zahtevaj novo.');
        if(s('password')!==s('confirm'))throw new Error('Gesli se ne ujemata.');
        const result=await authClient.resetPassword({newPassword:s('password'),token});if(result.error)throw new Error(result.error.message);setNotice('Geslo je spremenjeno. Zdaj se lahko prijaviš.');return;
      }
      if(step==='forgot'){
        const result=await authClient.requestPasswordReset({email:s('email'),redirectTo:'/reset-password'});if(result.error)throw new Error(result.error.message);setNotice('Če račun obstaja, boš po e-pošti prejel/a povezavo za novo geslo.');return;
      }
      if(step==='otp'){
        const result=await authClient.twoFactor.verifyOtp({code:s('code')});if(result.error)throw new Error('Koda ni veljavna ali je potekla.');location.assign('/');return;
      }
      const result=await authClient.signIn.email({email:s('email'),password:s('password')});if(result.error)throw new Error(result.error.status===429?'Preveč poskusov. Počakaj minuto.':'Prijava ni uspela. Preveri e-pošto in geslo.');
      if(result.data&&'twoFactorRedirect' in result.data&&result.data.twoFactorRedirect){
        setStep('otp');const sent=await authClient.twoFactor.sendOtp();if(sent.error)throw new Error('Pošiljanje kode ni uspelo. Preveri SMTP nastavitve in klikni ponovno pošiljanje.');setCooldown(60);setNotice('Prijavno kodo smo poslali na tvoj e-poštni naslov.');
      }else location.assign('/');
    }catch(err){setError(err instanceof Error?err.message:'Prišlo je do napake.');}finally{setBusy(false);}
  }
  const title=mode==='register'?'Ustvari svoj dom.':mode==='reset'?'Novo geslo.':step==='otp'?'Še en varen korak.':step==='forgot'?'Pozabljeno geslo?':'Dobrodošel/a doma.';
  return <main className="auth-shell"><section className="auth-story"><a href="/login" className="brand"><span className="brand-icon"><House size={23}/></span>domora<span className="brand-dot">.</span></a><div className="auth-story-content"><span className="eyebrow">MANJ ISKANJA. VEČ PREGLEDA.</span><h1>Vse za tvoj dom.<br/><em>Na svojem mestu.</em></h1><p>Stroški, pomembni papirji in mirnejši konec meseca. En prostor za stvari, ki štejejo.</p><div className="house-art" aria-hidden="true"><div className="art-roof"/><div className="art-house"><div className="art-window"/><div className="art-door"/></div><div className="art-card art-card-one"><Wallet size={22}/><span>Finance pod nadzorom</span><span className="art-check">✓</span></div><div className="art-card art-card-two"><FolderClosed size={22}/><span>Dokumenti na varnem</span><span className="art-check">✓</span></div></div></div><small>Urejeno življenje se začne doma.</small></section><section className="auth-main"><div className="auth-form-wrap"><span className="label-tag"><ShieldCheck size={15}/> ZASEBEN PROSTOR TVOJEGA DOMA</span><h2>{title}</h2><p className="muted">{mode==='register'?'Ustvari skupni račun za svoje gospodinjstvo. Družinske člane nato dodaš samo po imenu.':mode==='reset'?'Izberi dolgo in unikatno geslo.':step==='otp'?'Vnesi šestmestno kodo iz e-pošte. Velja pet minut.':step==='forgot'?'Poslali ti bomo povezavo za ponastavitev.':'Prijavi se za pregled financ in dokumentov.'}</p>
      {error&&<div role="alert" className="alert error">{error}</div>}{notice&&<div role="status" className="alert success">{notice}</div>}
      {ready&&<form onSubmit={submit} className="form-stack">
        {mode==='register'&&<><label>Ime gospodinjstva<input name="household" required maxLength={120} placeholder="Naš dom"/></label><label>Tvoje ime<input name="name" required maxLength={80} autoComplete="name"/></label></>}
        {mode!=='reset'&&step!=='otp'&&<label>E-poštni naslov<input name="email" type="email" required autoComplete="email" placeholder="ime@primer.si" maxLength={200}/></label>}
        {(mode==='register'||mode==='reset'||step==='password')&&<label>Geslo<input name="password" type="password" required minLength={mode==='login'?1:12} maxLength={128} autoComplete={mode==='login'?'current-password':'new-password'} placeholder={mode==='login'?'Tvoje geslo':'Najmanj 12 znakov'}/></label>}
        {(mode==='register'||mode==='reset')&&<label>Ponovi geslo<input name="confirm" type="password" required minLength={12} maxLength={128} autoComplete="new-password"/></label>}
        {mode==='login'&&step==='otp'&&<label>Prijavna koda<input name="code" className="otp-input" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required autoComplete="one-time-code" autoFocus placeholder="000000"/></label>}
        <button className="btn primary full" disabled={busy}>{busy?'Samo trenutek …':mode==='register'?'Ustvari račun':mode==='reset'?'Shrani novo geslo':step==='otp'?'Potrdi in vstopi':step==='forgot'?'Pošlji povezavo':'Nadaljuj'}<ArrowRight size={18}/></button>
      </form>}
      {mode==='register'&&<a className="link-btn" href="/login">Že imaš račun? Prijavi se.</a>}
      {mode==='login'&&step==='password'&&<a className="link-btn" href="/register">Prvič tukaj? Ustvari račun.</a>}
      {mode==='login'&&step==='password'&&<button className="link-btn" onClick={()=>{setStep('forgot');setError('');}}>Pozabljeno geslo?</button>}
      {mode==='login'&&step==='otp'&&<button className="link-btn" disabled={busy||cooldown>0} onClick={resend}><Mail size={15}/>{cooldown?`Ponovno pošiljanje čez ${cooldown} s`:'Ponovno pošlji kodo'}</button>}
      {(mode==='reset'||step!=='password')&&<a className="link-btn" href="/login"><ArrowLeft size={15}/> Nazaj na prijavo</a>}
      <div className="auth-security"><ShieldCheck size={17}/><span>Geslo + koda po e-pošti. Tvoji podatki ostanejo tvoji.</span></div>
    </div><small className="auth-footer">DOMORA · TVOJ DOM, TVOJ PREGLED</small></section></main>;
}

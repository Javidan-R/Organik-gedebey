'use client';
import { useRef, useState } from 'react';
import { LogOut, ShieldCheck } from 'lucide-react';
import { Input } from '@/components/atoms/input';
import { requestJson } from '@/lib/api/client';
export function RevokeSessions() {
  const [password,setPassword]=useState(''); const [pending,setPending]=useState(false); const [error,setError]=useState(''); const lock=useRef(false);
  async function revoke(event: React.FormEvent) {
    event.preventDefault(); if(lock.current)return;
    if(!password){setError('Cari şifrəni daxil edin');return;}
    lock.current=true;setPending(true);setError('');
    try{await requestJson('/api/account/security',{method:'DELETE',body:{currentPassword:password}});window.location.replace('/login?sessions=revoked');}
    catch(failure){setError(failure instanceof Error?failure.message:'Girişlər ləğv edilmədi');lock.current=false;setPending(false);}
  }
  return <section className="account-panel"><div className="account-section-label"><ShieldCheck size={22}/><div><h2>Bütün cihazlardan çıxış</h2><p>Bu cihaz daxil olmaqla əvvəlki girişlərin hamısını ləğv edin. Şifrəniz dəyişmir.</p></div></div><details className="account-revoke-details"><summary>Girişləri ləğv etmək istəyirəm <LogOut size={17}/></summary><form onSubmit={revoke} noValidate aria-busy={pending}><fieldset disabled={pending} className="account-password-form"><Input name="revokePassword" label="Təsdiq üçün cari şifrə" type="password" autoComplete="current-password" value={password} onChange={value=>{setPassword(value);setError('');}} maxLength={128} error={error} required/><button className="account-primary" type="submit" disabled={pending}><LogOut size={16}/>{pending?'Girişlər ləğv edilir…':'Bütün cihazlardan çıxış et'}</button></fieldset></form></details></section>;
}

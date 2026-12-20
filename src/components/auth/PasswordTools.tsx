'use client';
import { useState } from 'react';
import { KeyRound, Sparkles } from 'lucide-react';
import { generatePassword } from '@/lib/auth/password-generator';
export function PasswordTools({ onGenerate }: { onGenerate: (password: string) => void }) {
  const [notice, setNotice] = useState('');
  return <div className="auth-password-tools"><div><KeyRound size={17}/><span>Yeni şifrə seçməkdə kömək lazımdır?</span></div><button type="button" onClick={() => { try { onGenerate(generatePassword()); setNotice('Yeni şifrə forma sahələrinə yazıldı. Şifrə menecerinizdə saxlayın.'); } catch { setNotice('Şifrə yaradıla bilmədi. Öz şifrənizi daxil edin.'); } }}><Sparkles size={14}/>Güclü şifrə yarat</button>{notice && <small role="status">{notice}</small>}</div>;
}

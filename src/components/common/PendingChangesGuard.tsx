'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FilePenLine, X } from 'lucide-react';
import './pending-changes.css';

/** Protect internal sidebar/link navigation while a settings draft is dirty. */
export function PendingChangesGuard({ dirty, onDiscard }: { dirty: boolean; onDiscard: () => void }) {
  const [destination, setDestination] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  useEffect(() => {
    if (!dirty) return;
    const intercept = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const element = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!element || element.target === '_blank' || element.hasAttribute('download')) return;
      const target = new URL(element.href, window.location.href);
      if (target.origin !== window.location.origin || target.pathname === window.location.pathname) return;
      event.preventDefault(); event.stopPropagation();
      setDestination(target.pathname + target.search + target.hash);
    };
    document.addEventListener('click', intercept, true);
    return () => document.removeEventListener('click', intercept, true);
  }, [dirty]);
  useEffect(() => {
    const node = dialog.current;
    if (!destination || !node) return;
    node.showModal();
    const previous = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { node.close(); document.body.style.overflow = previous; };
  }, [destination]);
  if (!destination) return null;
  return <dialog ref={dialog} className="pending-changes-dialog" aria-labelledby="pending-changes-title" onCancel={event => { event.preventDefault(); setDestination(null); }} onClick={event => { if (event.target === event.currentTarget) setDestination(null); }}><div><button className="pending-changes-close" onClick={() => setDestination(null)} aria-label="Pəncərəni bağla"><X size={19}/></button><span className="pending-changes-symbol"><FilePenLine size={25}/></span><small>YADDA SAXLANMAMIŞ SEÇİMLƏR</small><h2 id="pending-changes-title">Dəyişiklikləriniz qalsın?</h2><p>Bu səhifədə yadda saxlamadığınız dəyişikliklər var. Davam etsəniz, həmin dəyişikliklər ləğv ediləcək.</p><div className="pending-changes-actions"><button autoFocus onClick={() => setDestination(null)}>Redaktəyə davam et</button><button onClick={() => { const href = destination; setDestination(null); onDiscard(); router.push(href); }}>Dəyişiklikləri ləğv et və keç</button></div></div></dialog>;
}

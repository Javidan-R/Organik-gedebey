'use client';

import toast from 'react-hot-toast';

let audio: AudioContext | undefined;

function playCartSound() {
  try {
    const Audio = window.AudioContext
      ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Audio) return;
    audio ??= new Audio();
    const context = audio;
    const chime = () => {
      const start = context.currentTime;
      [523.25, 659.25].forEach((frequency, index) => {
        const time = start + index * 0.075;
        const tone = context.createOscillator();
        const volume = context.createGain();
        tone.type = 'sine';
        tone.frequency.value = frequency;
        volume.gain.setValueAtTime(0.001, time);
        volume.gain.exponentialRampToValueAtTime(0.09, time + 0.02);
        volume.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
        tone.connect(volume);
        volume.connect(context.destination);
        tone.onended = () => { tone.disconnect(); volume.disconnect(); };
        tone.start(time);
        tone.stop(time + 0.17);
      });
    };
    if (context.state === 'running') chime();
    else void context.resume().then(chime).catch(() => {});
  } catch {
    // Audio can be unavailable even when the cart operation succeeds.
  }
}

export function showCartAddition(name: string, variant: string | undefined, added: number, requested: number, notify = true) {
  const label = variant ? `${name} · ${variant}` : name;
  if (added < 1) {
    toast.error('Səbətə əlavə edilmədi. Stoku və səbətdəki miqdarı yoxlayın.', { id: 'cart-add-failed' });
    return;
  }
  toast.dismiss('cart-add-failed');
  if (notify) toast.success(added < requested
    ? `${label} — mövcud stokdan ${added} ədəd əlavə edildi.`
    : `${label} — ${added} ədəd səbətə əlavə edildi.`);
  playCartSound();
}

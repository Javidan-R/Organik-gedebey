import { SupportPanel } from '@/components/ChatWidget';

export default function ChatPage() {
  return (
    <section className="mx-auto max-w-3xl px-3 py-6 sm:py-10">
      <header className="mb-5">
        <h1 className="font-serif text-4xl text-emerald-950">Yaylaq dəstək</h1>
        <p className="mt-2 text-sm text-slate-700">Sifariş və ya məhsul haqqında sualınızı yazın.</p>
      </header>
      <SupportPanel inline />
    </section>
  );
}

import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { storefrontInformation } from '@/data/storefront-information';
import { StorefrontContactLinks } from '@/components/StorefrontContactLinks';

type Props = { params: Promise<{ information: string }> };
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(storefrontInformation).map(information => ({ information }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { information } = await params;
  const page = Object.hasOwn(storefrontInformation, information) ? storefrontInformation[information] : null;
  return page ? { title: page.title, description: page.intro, alternates: { canonical: `/${information}` } } : {};
}

export default async function InformationPage({ params }: Props) {
  const { information } = await params;
  if (!Object.hasOwn(storefrontInformation, information)) notFound();
  const page = storefrontInformation[information];

  return (
    <main className="bg-[#f7f3e8] px-5 py-10 text-[#17372b] sm:px-8 sm:py-16">
      <article className="mx-auto max-w-5xl">
        <nav className="mb-5 text-sm" aria-label="Səhifə yolu"><Link href="/" className="underline underline-offset-4">Yaylaq</Link><span className="ml-3 text-[#516256]">/ {page.section}</span></nav>
        <header className="grid overflow-hidden rounded-3xl bg-[#17372b] text-[#fff8e8] md:grid-cols-[1.25fr_1fr]">
          <div className="p-7 sm:p-10">
            <h1 className="max-w-xl font-serif text-4xl leading-[1.05] sm:text-5xl">{page.title}</h1>
            <p className="mt-5 max-w-lg text-base leading-7 text-emerald-100/90">{page.intro}</p>
          </div>
          <div className="relative min-h-44 md:min-h-56"><Image src="/images/home/yaylaq-sufre.jpg" alt="" fill sizes="(max-width: 768px) 100vw, 42vw" className="object-cover" /></div>
        </header>
        {information === 'contact' && <StorefrontContactLinks />}
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {page.blocks.map(block => <section key={block.title} className="rounded-2xl border border-[#dcdccf] bg-[#fffdf5] p-6">
            <h2 className="font-serif text-2xl">{block.title}</h2>
            <p className="mt-3 text-sm leading-7 text-[#46564a]">{block.text}</p>
          </section>)}
        </div>
        <Link href={page.action.href} className="mt-8 inline-flex items-center gap-2 rounded-full bg-[#214e3a] px-5 py-3 text-sm font-bold text-white hover:bg-[#133224]">
          {page.action.label}<ArrowRight size={16} />
        </Link>
      </article>
    </main>
  );
}

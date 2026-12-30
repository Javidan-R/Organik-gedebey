'use client';

import Link from 'next/link';
import { ShieldAlert, ArrowLeft } from 'lucide-react';

export default function ForbiddenPage() {
  return (
    <div className="admin-page-enter grid min-h-[60vh] place-items-center p-6">
      <div className="max-w-md rounded-2xl border border-red-200 bg-white p-10 text-center shadow-sm">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-red-50">
          <ShieldAlert className="size-7 text-red-600" />
        </span>
        <h1 className="mt-4 text-2xl font-black text-slate-900">Giriş qadağandır</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Bu bölməyə daxil olmaq üçün tələb olunan icazəniz yoxdur.
          Əgər yanlış ünvana düşdüyünüzü düşünürsünüzsə, panelə qayıdın.
        </p>
        <Link
          href="/admin/dashboard"
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white"
        >
          <ArrowLeft className="size-4" /> Panelə qayıt
        </Link>
      </div>
    </div>
  );
}

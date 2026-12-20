import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Səbət – Yaylaq',
  description: 'Yaylaq səbət səhifəsi. Bal, qaymaq, pendir, bəhməz, sirkə və digər kənd məhsullarınızı səbətə əlavə edin və sifariş verin.',
  keywords: ['səbət', 'sifariş', 'alış-veriş', 'kənd məhsulları', 'bal', 'pendir', 'qaymaq', 'bəhməz', 'sirkə', 'Gədəbəy', 'online sifariş'],
  openGraph: {
    title: 'Səbət – Yaylaq',
    description: 'Kənd məhsullarınızı səbətə əlavə edin və sifariş verin.',
    images: ['/og-image.jpg'],
  },
  robots: {
    index: false,
    follow: true,
  },
};

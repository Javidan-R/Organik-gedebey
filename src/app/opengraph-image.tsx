import { ImageResponse } from 'next/og';

export const runtime = 'nodejs';
export const alt = 'Yaylaq – Təzə kənd məhsulları';
export const size = { width: 1200, height: 630 };

export default function Image() {
  return new ImageResponse(
    <div style={{
      background: '#16a34a',
      width: '100%',
      height: '100%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 24,
      fontSize: 60,
      fontWeight: 800,
      color: 'white',
    }}>
      <div style={{
        width: 44,
        height: 44,
        borderRadius: '2px 75% 2px 75%',
        background: '#dcfce7',
        transform: 'rotate(12deg)',
      }} />
      Yaylaq
    </div>,
    size,
  );
}

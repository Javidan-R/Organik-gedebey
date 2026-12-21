import { realpathSync } from 'node:fs';
import path from 'node:path';
import { networkInterfaces } from 'node:os';
import { pusherPublicConfig } from './src/lib/pusher/config';

// Dependencies may be kept on a local disk outside an iCloud-managed checkout.
const projectRoot = process.cwd();
const modulesPath = path.join(projectRoot, 'node_modules');
const modulesRealPath = realpathSync(modulesPath);
const modulesOutsideRoot = path.relative(projectRoot, modulesRealPath).startsWith(`..${path.sep}`);

// A phone on the same LAN uses this workstation's IP as the development origin.
const localDevAddresses = process.env.NODE_ENV === 'development'
  ? Object.values(networkInterfaces()).flatMap(entries => entries ?? [])
    .filter(entry => entry.family === 'IPv4' && !entry.internal
      && /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(entry.address))
    .map(entry => entry.address)
  : [];

// Both Channels transports must use the same public key and cluster.
const publicPusher = pusherPublicConfig(process.env.PUSHER_KEY, process.env.PUSHER_CLUSTER)
  ?? pusherPublicConfig(process.env.NEXT_PUBLIC_PUSHER_KEY, process.env.NEXT_PUBLIC_PUSHER_CLUSTER);

/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(process.env.YAYLAQ_STANDALONE === '1' ? { output: 'standalone' as const } : {}),
  env: {
    NEXT_PUBLIC_PUSHER_KEY: publicPusher?.key ?? '',
    NEXT_PUBLIC_PUSHER_CLUSTER: publicPusher?.cluster ?? '',
  },
  allowedDevOrigins: ['127.0.0.1', '[::1]', ...new Set(localDevAddresses)],
  turbopack: { root: projectRoot },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'res.cloudinary.com', pathname: '/**' },
      { protocol: 'https', hostname: 'images.unsplash.com', pathname: '/**' },
      { protocol: 'https', hostname: 'qadin.net', pathname: '/**' },
      {
        protocol: 'https',
        hostname: 'encrypted-tbn0.gstatic.com',
        pathname: '/**',
      },
    ],
    formats: ['image/avif', 'image/webp'],
    qualities: [70, 75, 82, 85],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 192, 256, 320, 384, 480],
    minimumCacheTTL: 86400,
  },
  serverExternalPackages: ['postgres', 'pg'],
  experimental: {
    // Avoid stale task references observed in the local Turbopack disk cache.
    ...(modulesOutsideRoot ? {
      turbopackAdditionalRoots: {
        localDependencies: { path: modulesRealPath },
      },
    } : {}),
    serverActions: {
      allowedOrigins: ['localhost:3000', 'yaylaq.com'],
    },
    optimizePackageImports: [
      'lucide-react',
      '@tanstack/react-query',
      'framer-motion',
      'react-icons',
      'recharts',
      'd3-scale',
    ],
  },
  compress: true,
  poweredByHeader: false,
  generateEtags: true,
  productionBrowserSourceMaps: false,
  async headers() {
    if (process.env.NODE_ENV !== 'production') return [];

    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-XSS-Protection', value: '1; mode=block' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(self)',
          },
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' https://fonts.gstatic.com",
              "img-src 'self' data: https: blob:",
              `connect-src 'self' https:${publicPusher ? ` wss://ws-${publicPusher.cluster}.pusher.com` : ''}`,
              "frame-src 'self'",
              "frame-ancestors 'none'",
              "media-src 'self'",
              "object-src 'none'",
              "base-uri 'self'",
              "form-action 'self'",
            ].join('; '),
          },
        ],
      },
      {
        source: '/images/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=3600, must-revalidate' },
        ],
      },
      {
        source: '/api/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'private, no-store',
          },
        ],
      },
      {
        // Admin panel — axtarış sistemlərindən gizli + heç vaxt keşlənmir
        source: '/admin/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive, nosnippet' },
          { key: 'Cache-Control', value: 'private, no-store, must-revalidate' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
        ],
      },
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
    ];
  },
  async redirects() {
    return [
      { source: '/about', destination: '/about-us', permanent: true },
      { source: '/category/:slug', destination: '/categories/:slug', permanent: true },
      { source: '/support', destination: '/chat', permanent: true },
      { source: '/guarantee', destination: '/quality', permanent: true },
      {
        source: '/home',
        destination: '/',
        permanent: true,
      },
    ];
  },
};

export default nextConfig;

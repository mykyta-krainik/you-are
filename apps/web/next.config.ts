import type { NextConfig } from 'next';

function apiUrl(): string {
  const fromEnv = process.env.API_URL;
  if (fromEnv) return fromEnv.replace(/\/+$/, '');
  if (process.env.VERCEL) throw new Error('API_URL must be set on Vercel');
  return 'http://localhost:4000';
}

const config: NextConfig = {
  transpilePackages: ['@you-are/shared'],
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiUrl()}/api/:path*` }];
  },
};

export default config;

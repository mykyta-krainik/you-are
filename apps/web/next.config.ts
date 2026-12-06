import type { NextConfig } from 'next';
import { apiOrigin } from './src/shared/config/api-origin';


const config: NextConfig = {
  transpilePackages: ['@you-are/shared'],
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiOrigin()}/api/:path*` }];
  },
};

export default config;

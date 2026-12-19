import type { NextConfig } from 'next';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';

const workspace = resolve(__dirname, '../..');
const localEnv = resolve(workspace, '.env.local');
if (existsSync(localEnv)) process.loadEnvFile(localEnv);

const nextConfig: NextConfig = {
  outputFileTracingRoot: workspace,
  reactStrictMode: true,
  serverExternalPackages: ['pdfkit'],
  webpack(config, { isServer }) {
    if (isServer) config.module.rules.push({
      test: /receipt-font\.ttf$/u,
      resourceQuery: /inline/u,
      type: 'asset',
      parser: { dataUrlCondition: () => true },
    });
    return config;
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },
  env: {
    NEXT_PUBLIC_APP_PORTAL: 'shared',
  },
};

export default nextConfig;
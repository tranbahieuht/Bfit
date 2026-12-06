import type { NextConfig } from 'next';

const staticExport = process.env.NEXT_PUBLIC_STATIC_EXPORT === '1';

const config: NextConfig = {
  output: staticExport ? 'export' : undefined,
  // Keep the POST route out of exports for hosts that only serve files.
  pageExtensions: staticExport ? ['tsx', 'ts', 'jsx', 'js'] : ['server.ts', 'tsx', 'ts', 'jsx', 'js'],
  basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? '',
  trailingSlash: true,
  poweredByHeader: false,
};

export default config;

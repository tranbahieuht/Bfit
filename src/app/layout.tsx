import type { Metadata } from 'next';
import '@fontsource-variable/manrope';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/ibm-plex-mono/400.css';
import { openingBootstrap } from '../experience/entry-motion';
import './globals.css';
import './opening.css';

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const url = process.env.NEXT_PUBLIC_SITE_URL;
const title = 'BFit — The Evolution of Living';
const description = 'BFit cá nhân hóa việc chăm sóc sức khỏe và lối sống với AI BANA và sự đồng hành của con người. Một thương hiệu thuộc Banana Group.';

export const metadata: Metadata = {
  title, description,
  ...(url ? { metadataBase: new URL(url), alternates: { canonical: `${base}/` } } : {}),
  icons: { icon: `${base}/brand.svg` },
  openGraph: {
    title, description, type: 'website', locale: 'vi_VN', siteName: 'BFit',
    ...(url ? { url: `${base}/`, images: [{ url: `${base}/share.jpg`, width: 1200, height: 630, alt: 'BFit — The Evolution of Living' }] } : {}),
  },
  twitter: { card: 'summary_large_image', title, description, ...(url ? { images: [`${base}/share.jpg`] } : {}) },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="vi" suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: openingBootstrap }} /></head>
    <body>{children}</body>
  </html>;
}

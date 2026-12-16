import type { Metadata } from 'next';
import '@fontsource-variable/geist/wght.css';
import '@fontsource/instrument-serif/latin-400-italic.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'OCAIS V2 | Scan Kiosk',
  description: 'Cabin QR code scanner for patient check-in',
  icons: { icon: '/ocais-192.png' },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

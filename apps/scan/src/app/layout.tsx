import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'OCAIS V2 | Scan Kiosk',
  description: 'Cabin QR code scanner for patient check-in',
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
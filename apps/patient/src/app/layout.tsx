import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'OCAIS V2 | Patient Portal',
  description: 'Patient appointment booking and queue tracking',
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
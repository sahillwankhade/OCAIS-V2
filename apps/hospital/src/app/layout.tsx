import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'OCAIS V2 | Hospital Portal',
  description: 'Hospital staff dashboard for clinic operations',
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
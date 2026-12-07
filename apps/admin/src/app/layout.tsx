import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'OCAIS V2 | Admin Portal',
  description: 'Super admin interface for hospital onboarding',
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
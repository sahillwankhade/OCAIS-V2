import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'OCAIS V2 | Display Board',
  description: 'Public waiting room queue display',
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
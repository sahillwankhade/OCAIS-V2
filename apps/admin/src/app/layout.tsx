import { LaunchWorker } from "../../../shared/src/launch";
import type { Metadata } from "next";
import "@fontsource-variable/geist/wght.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "./globals.css";
import "../../../shared/src/branch.css";

export const metadata: Metadata = {
  title: "OCAIS V2 | Admin Portal",
  description: "Super admin interface for hospital onboarding",
  icons: { icon: "/ocais-192.png" },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <LaunchWorker portal="admin" />
        {children}
      </body>
    </html>
  );
}

import { LaunchWorker } from "../../../shared/src/launch";
import type { Metadata } from "next";
import "@fontsource-variable/geist/wght.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "./globals.css";
import "../../../shared/src/branch.css";
import "@ocaise/ui/src/styles.css";
import "./hospital.css";

export const metadata: Metadata = {
  title: "OCAIS | Hospital Portal",
  description: "Hospital staff dashboard for clinic operations",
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
        <LaunchWorker portal="hospital" />
        {children}
      </body>
    </html>
  );
}

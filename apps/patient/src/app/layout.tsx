import { LaunchWorker } from "../../../shared/src/launch";
import type { Metadata, Viewport } from "next";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "./globals.css";
import "@ocaise/ui/src/styles.css";
import "./patient.css";
import "./login/auth.css";
import { PatientPreferences } from "./preferences";

export const metadata: Metadata = {
  title: "OCAIS | Appointments and queue tracking",
  description:
    "Find care, book a same-day appointment and follow your turn with OCAIS.",
};
export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: "#f7f7f2",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <LaunchWorker portal="patient" />
        <PatientPreferences>{children}</PatientPreferences>
      </body>
    </html>
  );
}

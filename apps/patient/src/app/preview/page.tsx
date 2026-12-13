import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { PatientApp } from "../patient-app";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "OCAIS | Local patient preview",
  robots: { index: false, follow: false },
};

export default async function Preview() {
  const host = (await headers()).get("host") ?? "";
  if (
    process.env.OCAIS_PATIENT_PREVIEW !== "1" ||
    !/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host)
  )
    notFound();
  return <PatientApp preview />;
}

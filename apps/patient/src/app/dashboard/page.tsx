import { PortalDashboard } from "@ocaise/apps-shared/dashboard";
import { PatientApp } from "../patient-app";

export const dynamic = "force-dynamic";
export const metadata = { title: "Patient dashboard | OCAIS" };

export default function Dashboard() {
  return (
    <PortalDashboard
      portal="patient"
      patientContent={<PatientApp preview={false} />}
    />
  );
}

import { AuthScreen } from "@ocaise/apps-shared/auth-screen";
import { Brand } from "@ocaise/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Patient sign in | OCAIS" };
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ expired?: string; intent?: string }>;
}) {
  const { expired, intent } = await searchParams;
  const destination =
    intent === "find" || intent === "doctors" || intent === "hospitals"
      ? intent
      : undefined;
  return (
    <AuthScreen
      portal="patient"
      patientBrand={<Brand />}
      patientIntent={destination}
      expired={expired === "1"}
    />
  );
}

import { notFound } from "next/navigation";
import { localBranches } from "@ocaise/apps-shared/branch-api";
import { BranchEnrollment } from "@ocaise/apps-shared/branch-forms";
import { AuthLanguagePicker } from "@ocaise/apps-shared/auth-localization";
import { StaffEnrollment } from "../staff-enroll";

export const dynamic = "force-dynamic";
export default async function Enrollment({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string }>;
}) {
  if (!localBranches()) notFound();
  const { kind } = await searchParams;
  return (
    <>
      <AuthLanguagePicker />
      {kind === "staff" ? <StaffEnrollment /> : <BranchEnrollment />}
    </>
  );
}

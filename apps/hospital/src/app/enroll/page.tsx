import { notFound } from "next/navigation";
import { localBranches } from "@ocaise/apps-shared/branch-api";
import { BranchEnrollment } from "@ocaise/apps-shared/branch-forms";
import { AuthLanguagePicker } from "@ocaise/apps-shared/auth-localization";

export const dynamic = "force-dynamic";
export default function Enrollment() {
  if (!localBranches()) notFound();
  return (
    <>
      <AuthLanguagePicker />
      <BranchEnrollment />
    </>
  );
}

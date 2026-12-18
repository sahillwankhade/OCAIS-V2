import { PortalDashboard } from "@ocaise/apps-shared/dashboard";
import { LocalizedText } from "@ocaise/apps-shared/auth-localization";
import { SignOut } from "@ocaise/apps-shared/sign-out";
import { StaffHeader, Workspace } from "../workspace";

export const dynamic = "force-dynamic";
export default function Dashboard() {
  return (
    <div className="oc hospital">
      <StaffHeader>
        <span className="account">
          <LocalizedText value="Staff account" />
        </span>
        <SignOut />
      </StaffHeader>
      <PortalDashboard
        portal="hospital"
        hospitalContent={({ role, hospitalName, hospitalId }, switcher) => (
          <Workspace
            key={hospitalId + role}
            role={role}
            hospital={hospitalName}
            hospitalId={hospitalId}
            controls={switcher}
            authority
          />
        )}
      />
    </div>
  );
}

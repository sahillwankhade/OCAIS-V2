import { NotificationOverview } from './notification-ui';
import { ReportingDashboard } from './report-ui';
import { MaintenanceEditor, MaintenanceNotices } from './maintenance-ui';
import { FinancialReview } from './financial-review';
import { BranchRegister, BranchSetup } from './branch-forms';
import { localBranches } from './branch-api';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { loadPortalSession, loadStaffContexts, staffContextVersion, type HumanPortal } from './portal-auth';
import { StaffSession } from './staff-session';
import { SignOut } from './sign-out';
import { PatientMfaSettings } from './security-settings';
import { AuthLanguagePicker, LocalizedText } from './auth-localization';
import { StaffContextSwitcher, type StaffContextOption } from './staff-context-switcher';

const headings = {
  patient: 'Patient dashboard', doctor: 'Doctor dashboard', receptionist: 'Reception dashboard',
  admin: 'Hospital administration', superadmin: 'Platform administration', station: 'Station',
};

export async function PortalDashboard({ portal, patientContent, hospitalContent }: {
  portal: HumanPortal;
  patientContent?: React.ReactNode;
  hospitalContent?: (active: Pick<StaffContextOption, 'role' | 'hospitalName' | 'hospitalId'>, switcher: React.ReactNode) => React.ReactNode;
}) {
  const cookie = (await headers()).get('cookie') ?? '';
  const current = await loadPortalSession(portal, cookie);
  if (current === 'refreshing') return (
    <main className="mx-auto max-w-lg px-5 py-12">
      <h1 className="text-2xl font-semibold"><LocalizedText value="Refreshing your session" /></h1>
      <a className="mt-4 inline-block underline" href="/dashboard"><LocalizedText value="Try again" /></a>
    </main>
  );
  if (!current) redirect('/login?expired=1');
  if (portal === 'patient' && current.session.identity.role === 'patient' && patientContent) return <><MaintenanceNotices />{patientContent}</>;
  if (portal === 'hospital') {
    const identity = current.session.identity;
    if (!('staffId' in identity)) redirect('/login?expired=1');
    const contexts = await loadStaffContexts(cookie, identity);
    const active = contexts.filter(context => context.active);
    const match = active.length === 1 && active[0].role === identity.role &&
      active[0].hospitalId === identity.hospitalId;
    const version = staffContextVersion(current.nativeId);
    return <StaffSession key={version} version={version}>
      <MaintenanceNotices />
      {match && hospitalContent
        ? hospitalContent({ role: active[0].role, hospitalName: active[0].hospitalName, hospitalId: active[0].hospitalId }, <><StaffContextSwitcher contexts={contexts} />{localBranches() && identity.role==='admin' && <BranchSetup key={identity.hospitalId} branch={identity.hospitalId}/>}</>)
        : <main><LocalizedText value="This request could not be completed. Try again." /> <a href="/dashboard"><LocalizedText value="Try again" /></a></main>}
    </StaffSession>;
  }
  const content = <>
    <h1 className="mt-5 text-2xl font-semibold tracking-tight"><LocalizedText value={headings[current.session.identity.role]} /></h1>
    {current.session.identity.role === 'patient' && <PatientMfaSettings />}
    {portal==='admin' && localBranches() && <BranchRegister/>}
    {portal==='admin' && <><MaintenanceNotices/><ReportingDashboard platform/><FinancialReview/><NotificationOverview/><MaintenanceEditor/></>}
  </>;
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-4 text-[0.9375rem] text-slate-950 sm:px-6 sm:py-5">
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center justify-between gap-4 border-b border-slate-300 pb-3">
          <a className="font-semibold" href="/">OCAIS V2</a><div className="flex flex-wrap items-center gap-3"><AuthLanguagePicker /><SignOut /></div>
        </header>
        {content}
      </div>
    </main>
  );
}

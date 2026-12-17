"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useAuthLanguage } from "@ocaise/apps-shared/auth-localization";

type Role = "admin" | "doctor" | "receptionist";
type View = {
  actor: { actorId: string; role: Role };
  departments: Array<{
    id: string;
    name: string;
    active: boolean;
    version: number;
  }>;
  policies: Array<{
    id: string;
    assignment_id: string | null;
    revision: number;
    max_visits: number;
    booking_cutoff_minutes: number;
    walkin_percent: number;
    opening_lead_minutes: number;
    consultation_duration_minutes: number;
    superseded_at: string | null;
  }>;
  staff: Array<{
    membershipId: string;
    staffId: string;
    employeeId: string;
    fullName: string;
    officialEmail: string;
    active: boolean;
    roles: Array<{
      grantId: string;
      role: Role;
      doctorId: string | null;
      active: boolean;
    }>;
  }>;
  requests: Array<{
    id: string;
    role: Role;
    state: "proposed" | "approved";
    version: number;
    fullName: string;
    officialEmail: string;
    appliedGrantId: string | null;
    doctorId: string | null;
  }>;
  assignments: Array<{
    id: string;
    grantId: string;
    role: "doctor" | "receptionist";
    title: string;
    active: boolean;
    doctorId: string | null;
    periods: Array<{
      id: string;
      weekdays: number[];
      startsAt: string;
      endsAt: string;
      effectiveFrom: string;
      effectiveTo: string | null;
      cabinReference: string | null;
      breaks: Array<{ startsAt: string; endsAt: string }>;
    }>;
  }>;
  leave: Array<{
    id: string;
    staff_id: string;
    starts_on: string;
    ends_on: string;
    reason: string;
    state: string;
    version: number;
  }>;
  attendance: Array<{
    id: string;
    staffId: string;
    assignmentId: string | null;
    workDate: string;
    status: string;
    source: string;
    correctionOf: string | null;
  }>;
};

async function call(body: Record<string, unknown>) {
  const response = await fetch("/api/staff", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-OCAIS-Request": "1" },
    body: JSON.stringify({ request: crypto.randomUUID(), ...body }),
  });
  if (!response.ok) throw new Error("Unavailable");
  return response.json();
}

export function HospitalAuthority({
  role,
  page,
}: {
  role: Role;
  page: string;
}) {
  const { language } = useAuthLanguage();
  const say = (en: string, hi: string, mr: string) =>
    ({ en, hi, mr })[language];
  const [view, setView] = useState<View>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const refresh = useCallback(async () => {
    setView(await call({ contract: "staff", action: "list" }));
  }, []);
  useEffect(() => {
    void refresh().catch(() => setMessage(say(
      "Authoritative staff services are unavailable.",
      "प्राधिकृत कर्मचारी सेवाएँ उपलब्ध नहीं हैं।",
      "प्राधिकृत कर्मचारी सेवा उपलब्ध नाही.",
    )));
  }, [refresh, language]);
  async function run(task: () => Promise<void>, success: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      await task();
      await refresh();
      setMessage(success);
    } catch {
      setMessage(say(
        "Not saved. Check the details, independent approval and session.",
        "सहेजा नहीं गया। विवरण, स्वतंत्र अनुमोदन और सत्र जाँचें।",
        "जतन झाले नाही. तपशील, स्वतंत्र मंजुरी आणि सत्र तपासा.",
      ));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  if (!view)
    return (
      <section className="panel authority-panel" aria-busy="true">
        <h2>{say("Loading hospital authority", "अस्पताल प्राधिकरण लोड हो रहा है", "रुग्णालय अधिकार लोड होत आहे")}</h2>
        <p aria-live="polite">{message}</p>
      </section>
    );
  const activePolicy = view.policies.find(
    (policy) => policy.assignment_id === null && !policy.superseded_at,
  );
  const canManage = role === "admin";

  if (page === "departments")
    return (
      <AuthoritySection
        title={say("Departments", "विभाग", "विभाग")}
        message={message}
        busy={busy}
      >
        {canManage && (
          <form
            className="authority-form"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              void run(async () => {
                if (!await call({
                  contract: "staff",
                  action: "department_upsert",
                  version: 0,
                  name: form.get("name"),
                })) throw new Error("Denied");
              }, say("Department created", "विभाग बनाया गया", "विभाग तयार झाला"));
            }}
          >
            <label>
              {say("Department name", "विभाग का नाम", "विभागाचे नाव")}
              <input name="name" required maxLength={100} />
            </label>
            <button className="action" disabled={busy}>
              {say("Add department", "विभाग जोड़ें", "विभाग जोडा")}
            </button>
          </form>
        )}
        <AuthorityTable
          headings={[say("Department", "विभाग", "विभाग"), say("Status", "स्थिति", "स्थिती"), say("Action", "कार्रवाई", "कृती")]}
          rows={view.departments.map((department) => [
            department.name,
            department.active ? say("Active", "सक्रिय", "सक्रिय") : say("Inactive", "निष्क्रिय", "निष्क्रिय"),
            canManage && department.active ? (
              <button
                key={department.id}
                className="action secondary"
                disabled={busy}
                onClick={() => void run(async () => {
                  if (!await call({
                    contract: "staff",
                    action: "department_deactivate",
                    id: department.id,
                    version: department.version,
                  })) throw new Error("Denied");
                }, say("Department deactivated", "विभाग निष्क्रिय किया गया", "विभाग निष्क्रिय केला"))}
              >
                {say("Deactivate", "निष्क्रिय करें", "निष्क्रिय करा")}
              </button>
            ) : "—",
          ])}
        />
      </AuthoritySection>
    );

  if (page === "capacity" || page === "settings")
    return (
      <AuthoritySection
        title={say("Schedules and capacity", "समय और क्षमता", "वेळापत्रक व क्षमता")}
        message={message}
        busy={busy}
      >
        {canManage && (
          <form
            className="authority-form"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              void run(async () => {
                if (!await call({
                  contract: "schedule",
                  action: "policy_set",
                  version: activePolicy?.revision ?? 0,
                  maxVisits: Number(form.get("maxVisits")),
                  cutoffMinutes: Number(form.get("cutoff")),
                  walkinPercent: Number(form.get("walkin")),
                  openingLeadMinutes: Number(form.get("lead")),
                  durationMinutes: Number(form.get("duration")),
                })) throw new Error("Denied");
              }, say("Capacity saved for future decisions", "क्षमता भविष्य के निर्णयों के लिए सहेजी गई", "क्षमता पुढील निर्णयांसाठी जतन केली"));
            }}
          >
            <NumberField name="maxVisits" label={say("Maximum visits", "अधिकतम विज़िट", "कमाल भेटी")} value={activePolicy?.max_visits ?? 30} />
            <NumberField name="cutoff" label={say("Cutoff minutes", "कटऑफ मिनट", "कटऑफ मिनिटे")} value={activePolicy?.booking_cutoff_minutes ?? 60} />
            <NumberField name="walkin" label={say("Protected walk-in %", "संरक्षित वॉक-इन %", "संरक्षित वॉक-इन %")} value={activePolicy?.walkin_percent ?? 30} />
            <NumberField name="lead" label={say("Opening lead minutes", "खुलने से पहले मिनट", "उघडण्यापूर्वीची मिनिटे")} value={activePolicy?.opening_lead_minutes ?? 120} />
            <NumberField name="duration" label={say("Duration fallback", "अवधि विकल्प", "कालावधी पर्याय")} value={activePolicy?.consultation_duration_minutes ?? 5} />
            <button className="action" disabled={busy}>{say("Save policy", "नीति सहेजें", "धोरण जतन करा")}</button>
          </form>
        )}
        {role !== "receptionist" && view.assignments.length > 0 && (
          <ScheduleForm
            assignments={view.assignments}
            busy={busy}
            run={run}
            say={say}
          />
        )}
        <AuthorityTable
          headings={[say("Assignment", "नियुक्ति", "नियुक्ती"), say("Periods", "अवधि", "कालावधी"), say("Cabin", "कक्ष", "कक्ष")]}
          rows={view.assignments.map((assignment) => [
            assignment.title,
            assignment.periods.map((period) =>
              `${period.startsAt.slice(0, 5)}–${period.endsAt.slice(0, 5)} (${period.weekdays.join(",")})`,
            ).join(" · ") || "—",
            assignment.periods.map((period) => period.cabinReference).filter(Boolean).join(", ") || "—",
          ])}
        />
      </AuthoritySection>
    );

  if (page === "attendance")
    return (
      <AuthoritySection
        title={say("Attendance and leave", "उपस्थिति और छुट्टी", "हजेरी व रजा")}
        message={message}
        busy={busy}
      >
        <LeaveForm busy={busy} run={run} say={say} />
        {canManage && (
          <AttendanceForm staff={view.staff} assignments={view.assignments} busy={busy} run={run} say={say} />
        )}
        {canManage && (
          <>
            <AuthorityTable
              headings={[say("Staff", "कर्मचारी", "कर्मचारी"), say("Date", "तारीख", "तारीख"), say("Recorded state", "दर्ज स्थिति", "नोंदवलेली स्थिती")]}
              rows={view.attendance.map((record) => [
                view.staff.find((member) => member.staffId === record.staffId)?.fullName ?? record.staffId,
                record.workDate,
                record.status,
              ])}
            />
            <AttendanceCorrectionForm attendance={view.attendance} busy={busy} run={run} say={say} />
          </>
        )}
        <AuthorityTable
          headings={[say("Staff", "कर्मचारी", "कर्मचारी"), say("Date", "तारीख", "तारीख"), say("State", "स्थिति", "स्थिती"), say("Action", "कार्रवाई", "कृती")]}
          rows={view.leave.map((leave) => [
            view.staff.find((member) => member.staffId === leave.staff_id)?.fullName ?? leave.staff_id,
            `${leave.starts_on} – ${leave.ends_on}`,
            leave.state,
            canManage && leave.state === "pending" ? (
              <button
                key={leave.id}
                className="action secondary"
                disabled={busy}
                onClick={() => void run(async () => {
                  if (!await call({
                    contract: "attendance",
                    action: "leave_decide",
                    id: leave.id,
                    version: leave.version,
                    decision: "approve",
                    reason: "Independent hospital approval",
                  })) throw new Error("Denied");
                }, say("Leave approved", "छुट्टी स्वीकृत", "रजा मंजूर"))}
              >
                {say("Approve", "स्वीकृत करें", "मंजूर करा")}
              </button>
            ) : "—",
          ])}
        />
      </AuthoritySection>
    );

  if (page === "schedule" || page === "profile")
    return (
      <AuthoritySection
        title={page === "profile" ? say("My verified profile", "मेरी सत्यापित प्रोफ़ाइल", "माझे पडताळलेले प्रोफाइल") : say("My schedule", "मेरा समय", "माझे वेळापत्रक")}
        message={message}
        busy={busy}
      >
        <AuthorityTable
          headings={[say("Name", "नाम", "नाव"), say("Employee ID", "कर्मचारी आईडी", "कर्मचारी आयडी"), say("Roles", "भूमिकाएँ", "भूमिका")]}
          rows={view.staff.map((member) => [
            member.fullName,
            member.employeeId,
            member.roles.filter((grant) => grant.active).map((grant) => grant.role).join(", "),
          ])}
        />
        {page === "schedule" && (
          <>
            <AuthorityTable
              headings={[say("Assignment", "नियुक्ति", "नियुक्ती"), say("Periods", "अवधि", "कालावधी"), say("Cabin", "कक्ष", "कक्ष")]}
              rows={view.assignments.map((assignment) => [
                assignment.title,
                assignment.periods.map((period) =>
                  `${period.startsAt.slice(0, 5)}–${period.endsAt.slice(0, 5)} (${period.weekdays.join(",")})`,
                ).join(" · ") || "—",
                assignment.periods.map((period) => period.cabinReference).filter(Boolean).join(", ") || "—",
              ])}
            />
            <ScheduleForm assignments={view.assignments} busy={busy} run={run} say={say} />
            <LeaveForm busy={busy} run={run} say={say} />
          </>
        )}
      </AuthoritySection>
    );

  if (page !== "staff")
    return (
      <AuthoritySection
        title={say("Hospital authority", "अस्पताल प्राधिकरण", "रुग्णालय अधिकार")}
        message={message}
        busy={busy}
      >
        <p>
          {say(
            "Signed hospital records are connected. Booking, queue and financial operations remain closed in Phase 7C.",
            "हस्ताक्षरित अस्पताल रिकॉर्ड जुड़े हैं। बुकिंग, कतार और वित्तीय कार्य Phase 7C में बंद हैं।",
            "स्वाक्षरीत रुग्णालय नोंदी जोडल्या आहेत. बुकिंग, रांग आणि आर्थिक कार्ये Phase 7C मध्ये बंद आहेत.",
          )}
        </p>
      </AuthoritySection>
    );

  return (
    <AuthoritySection
      title={say("Staff management", "कर्मचारी प्रबंधन", "कर्मचारी व्यवस्थापन")}
      message={message}
      busy={busy}
    >
      {canManage && (
        <StaffRegisterForm
          departments={view.departments.filter((department) => department.active)}
          busy={busy}
          run={run}
          say={say}
        />
      )}
      <AuthorityTable
        headings={[say("Proposed role", "प्रस्तावित भूमिका", "प्रस्तावित भूमिका"), say("Person", "व्यक्ति", "व्यक्ती"), say("State", "स्थिति", "स्थिती"), say("Action", "कार्रवाई", "कृती")]}
        rows={view.requests.map((request) => [
          request.role,
          request.fullName,
          request.state,
          <span className="authority-actions" key={request.id}>
            {canManage && request.state === "proposed" && (
              <button
                className="action"
                disabled={busy}
                onClick={() => void run(async () => {
                  if (!await call({
                    contract: "staff",
                    action: "grant_decide",
                    id: request.id,
                    version: request.version,
                    decision: "approve",
                    reason: "Independent hospital approval",
                  })) throw new Error("Denied");
                }, say("Role approved", "भूमिका स्वीकृत", "भूमिका मंजूर"))}
              >
                {say("Approve", "स्वीकृत करें", "मंजूर करा")}
              </button>
            )}
            {canManage && request.state === "approved" && !view.staff.some((member) => member.officialEmail === request.officialEmail) && (
              <button
                className="action"
                disabled={busy}
                onClick={() => void run(async () => {
                  if (!await call({
                    contract: "staff",
                    action: "staff_invite",
                    id: request.id,
                  })) throw new Error("Denied");
                }, say("Invitation placed in the isolated local mailbox", "निमंत्रण अलग स्थानीय मेलबॉक्स में रखा गया", "निमंत्रण वेगळ्या स्थानिक मेलबॉक्समध्ये ठेवले"))}
              >
                {say("Issue invitation", "निमंत्रण जारी करें", "निमंत्रण द्या")}
              </button>
            )}
            {canManage && request.state === "approved" && view.staff.some((member) => member.officialEmail === request.officialEmail) && (
              <button
                className="action"
                disabled={busy}
                onClick={() => void run(async () => {
                  if (!await call({
                    contract: "staff",
                    action: "grant_apply",
                    id: request.id,
                  })) throw new Error("Denied");
                }, say("Role added to the existing identity", "मौजूदा पहचान में भूमिका जोड़ी गई", "विद्यमान ओळखीत भूमिका जोडली"))}
              >
                {say("Apply to identity", "पहचान से जोड़ें", "ओळखीशी जोडा")}
              </button>
            )}
          </span>,
        ])}
      />
      <AuthorityTable
        headings={[say("Staff", "कर्मचारी", "कर्मचारी"), say("Employee ID", "कर्मचारी आईडी", "कर्मचारी आयडी"), say("Roles", "भूमिकाएँ", "भूमिका"), say("Action", "कार्रवाई", "कृती")]}
        rows={view.staff.map((member) => [
          <span key={member.staffId}>{member.fullName}<small>{member.officialEmail}</small></span>,
          member.employeeId,
          member.roles.filter((grant) => grant.active).map((grant) => grant.role).join(", "),
          <span className="authority-actions" key={member.membershipId}>
            {canManage && member.roles.filter((grant) => grant.active && ["doctor", "receptionist"].includes(grant.role) && !view.assignments.some((assignment) => assignment.grantId === grant.grantId)).map((grant) => (
              <button
                key={grant.grantId}
                className="action secondary"
                disabled={busy}
                onClick={() => void run(async () => {
                  if (!await call({
                    contract: "schedule",
                    action: "assignment_create",
                    grantId: grant.grantId,
                    title: grant.role === "doctor" ? "Doctor duty" : "Reception duty",
                  })) throw new Error("Denied");
                }, say("Assignment created", "नियुक्ति बनाई गई", "नियुक्ती तयार झाली"))}
              >
                {say("Create duty", "ड्यूटी बनाएँ", "ड्युटी तयार करा")}
              </button>
            ))}
            {canManage && member.roles.filter((grant) => grant.active && grant.role !== "admin").map((grant) => (
              <button
                key={grant.grantId}
                className="action secondary"
                disabled={busy}
                onClick={() => void run(async () => {
                  if (!await call({
                    contract: "staff",
                    action: "grant_revoke",
                    grantId: grant.grantId,
                    reason: "Authorized hospital revocation",
                  })) throw new Error("Denied");
                }, say("Role revoked; old sessions no longer authorize it", "भूमिका रद्द; पुराने सत्र अब अधिकृत नहीं हैं", "भूमिका रद्द; जुनी सत्रे आता अधिकृत नाहीत"))}
              >
                {say("Revoke", "रद्द करें", "रद्द करा")}
              </button>
            ))}
          </span>,
        ])}
      />
    </AuthoritySection>
  );
}

function AuthoritySection({
  title,
  message,
  busy,
  children,
}: {
  title: string;
  message: string;
  busy: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="panel authority-panel stack" aria-busy={busy}>
      <h2>{title}</h2>
      <p className="authority-note" role="status" aria-live="polite">{message}</p>
      {children}
    </section>
  );
}

function AuthorityTable({
  headings,
  rows,
}: {
  headings: string[];
  rows: React.ReactNode[][];
}) {
  return (
    <div className="authority-table-scroll">
      <table>
        <thead><tr>{headings.map((heading) => <th key={heading}>{heading}</th>)}</tr></thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={headings.length}>—</td></tr>
          ) : rows.map((row, index) => (
            <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function NumberField({
  name,
  label,
  value,
}: {
  name: string;
  label: string;
  value: number;
}) {
  return (
    <label>
      {label}
      <input name={name} type="number" min={0} defaultValue={value} required />
    </label>
  );
}

function StaffRegisterForm({
  departments,
  busy,
  run,
  say,
}: {
  departments: View["departments"];
  busy: boolean;
  run: (task: () => Promise<void>, success: string) => Promise<void>;
  say: (en: string, hi: string, mr: string) => string;
}) {
  const [role, setRole] = useState<Role>("doctor");
  return (
    <form
      className="authority-form"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const employment = {
          employeeId: form.get("employeeId"),
          designation: form.get("designation"),
          engagementType: form.get("engagementType"),
          joiningDate: form.get("joiningDate"),
          authorizedConfirmation: true,
          department: form.get("department"),
          ...(role === "doctor" ? {
            professionalTitle: form.get("professionalTitle"),
            primarySpecialty: form.get("primarySpecialty"),
            qualifications: form.get("qualifications"),
            registrationNumber: form.get("registrationNumber"),
            registrationAuthority: form.get("registrationAuthority"),
          } : {}),
        };
        void run(async () => {
          if (!await call({
            contract: "staff",
            action: "staff_register",
            email: form.get("email"),
            fullName: form.get("fullName"),
            verificationEvidence: form.get("verificationEvidence"),
            role,
            employment,
          })) throw new Error("Denied");
        }, say("Role proposal saved for independent approval", "स्वतंत्र अनुमोदन के लिए भूमिका प्रस्ताव सहेजा गया", "स्वतंत्र मंजुरीसाठी भूमिका प्रस्ताव जतन केला"));
      }}
    >
      <label>{say("Verified official email", "सत्यापित कार्यालय ईमेल", "पडताळलेला कार्यालयीन ईमेल")}<input name="email" type="email" required /></label>
      <label>{say("Full name", "पूरा नाम", "पूर्ण नाव")}<input name="fullName" required maxLength={160} /></label>
      <label>{say("Synthetic verification reference", "सिंथेटिक सत्यापन संदर्भ", "कृत्रिम पडताळणी संदर्भ")}<input name="verificationEvidence" required autoComplete="off" /></label>
      <label>{say("Role", "भूमिका", "भूमिका")}
        <select name="role" value={role} onChange={(event) => setRole(event.target.value as Role)}>
          <option value="doctor">Doctor</option>
          <option value="receptionist">Receptionist</option>
          <option value="admin">Administrator</option>
        </select>
      </label>
      <label>{say("Employee ID", "कर्मचारी आईडी", "कर्मचारी आयडी")}<input name="employeeId" required maxLength={64} /></label>
      <label>{say("Designation", "पद", "पद")}<input name="designation" required /></label>
      <label>{say("Engagement", "नियुक्ति प्रकार", "नियुक्ती प्रकार")}
        <select name="engagementType" defaultValue="consultant">
          {["owner", "permanent", "visiting", "consultant", "contract", "temporary"].map((value) => <option key={value}>{value}</option>)}
        </select>
      </label>
      <label>{say("Joining date", "नियुक्ति तिथि", "नियुक्ती तारीख")}<input name="joiningDate" type="date" required /></label>
      <label>{say("Department", "विभाग", "विभाग")}
        <select name="department" required={role === "doctor"}>
          <option value="">—</option>
          {departments.map((department) => <option key={department.id}>{department.name}</option>)}
        </select>
      </label>
      {role === "doctor" && (
        <>
          <label>{say("Professional title", "पेशेवर उपाधि", "व्यावसायिक पदवी")}<input name="professionalTitle" required /></label>
          <label>{say("Primary specialty", "मुख्य विशेषज्ञता", "मुख्य वैशिष्ट्य")}<input name="primarySpecialty" required /></label>
          <label>{say("Qualifications", "योग्यताएँ", "पात्रता")}<input name="qualifications" required /></label>
          <label>{say("Registration number", "पंजीकरण संख्या", "नोंदणी क्रमांक")}<input name="registrationNumber" required /></label>
          <label>{say("Registering authority", "पंजीकरण प्राधिकरण", "नोंदणी प्राधिकरण")}<input name="registrationAuthority" required /></label>
        </>
      )}
      <button className="action" disabled={busy}>{say("Propose role", "भूमिका प्रस्तावित करें", "भूमिका प्रस्तावित करा")}</button>
    </form>
  );
}

function ScheduleForm({
  assignments,
  busy,
  run,
  say,
}: {
  assignments: View["assignments"];
  busy: boolean;
  run: (task: () => Promise<void>, success: string) => Promise<void>;
  say: (en: string, hi: string, mr: string) => string;
}) {
  return (
    <form
      className="authority-form"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const weekdays = form.getAll("weekdays").map(Number);
        const breaks = form.get("breakStart") && form.get("breakEnd")
          ? [{ startsAt: form.get("breakStart"), endsAt: form.get("breakEnd") }]
          : [];
        void run(async () => {
          if (!await call({
            contract: "schedule",
            action: "period_add",
            assignmentId: form.get("assignmentId"),
            weekdays,
            startsAt: form.get("startsAt"),
            endsAt: form.get("endsAt"),
            effectiveFrom: form.get("effectiveFrom"),
            effectiveTo: form.get("effectiveTo") || undefined,
            cabinReference: form.get("cabinReference") || undefined,
            breaks,
          })) throw new Error("Denied");
        }, say("Schedule period saved", "समय अवधि सहेजी गई", "वेळेचा कालावधी जतन केला"));
      }}
    >
      <label>{say("Assignment", "नियुक्ति", "नियुक्ती")}
        <select name="assignmentId" required>
          {assignments.map((assignment) => <option key={assignment.id} value={assignment.id}>{assignment.title}</option>)}
        </select>
      </label>
      <fieldset className="authority-days">
        <legend>{say("Working days", "कार्य दिवस", "कामकाजाचे दिवस")}</legend>
        {[["1", "Mon"], ["2", "Tue"], ["3", "Wed"], ["4", "Thu"], ["5", "Fri"], ["6", "Sat"], ["7", "Sun"]].map(([value, label]) => (
          <label key={value}><input name="weekdays" type="checkbox" value={value} defaultChecked={Number(value) <= 5} />{label}</label>
        ))}
      </fieldset>
      <label>{say("Starts", "शुरू", "सुरू")}<input name="startsAt" type="time" required /></label>
      <label>{say("Ends", "समाप्त", "संपते")}<input name="endsAt" type="time" required /></label>
      <label>{say("Effective from", "प्रभावी से", "प्रभावीपासून")}<input name="effectiveFrom" type="date" required /></label>
      <label>{say("Effective to", "प्रभावी तक", "प्रभावीपर्यंत")}<input name="effectiveTo" type="date" /></label>
      <label>{say("Cabin (optional)", "कक्ष (वैकल्पिक)", "कक्ष (ऐच्छिक)")}<input name="cabinReference" /></label>
      <label>{say("Break starts", "विराम शुरू", "विराम सुरू")}<input name="breakStart" type="time" /></label>
      <label>{say("Break ends", "विराम समाप्त", "विराम संपते")}<input name="breakEnd" type="time" /></label>
      <button className="action" disabled={busy}>{say("Add period", "अवधि जोड़ें", "कालावधी जोडा")}</button>
    </form>
  );
}

function LeaveForm({
  busy,
  run,
  say,
}: {
  busy: boolean;
  run: (task: () => Promise<void>, success: string) => Promise<void>;
  say: (en: string, hi: string, mr: string) => string;
}) {
  return (
    <form
      className="authority-form"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        void run(async () => {
          if (!await call({
            contract: "attendance",
            action: "leave_request",
            startsOn: form.get("startsOn"),
            endsOn: form.get("endsOn"),
            reason: form.get("reason"),
          })) throw new Error("Denied");
        }, say("Leave request pending independent approval", "छुट्टी अनुरोध स्वतंत्र स्वीकृति का प्रतीक्षा में है", "रजा विनंती स्वतंत्र मंजुरीच्या प्रतीक्षेत"));
      }}
    >
      <label>{say("Leave from", "छुट्टी से", "रजा पासून")}<input name="startsOn" type="date" required /></label>
      <label>{say("Leave to", "छुट्टी तक", "रजा पर्यंत")}<input name="endsOn" type="date" required /></label>
      <label>{say("Reason", "कारण", "कारण")}<input name="reason" required maxLength={300} /></label>
      <button className="action secondary" disabled={busy}>{say("Request leave", "छुट्टी माँगें", "रजा मागा")}</button>
    </form>
  );
}

function AttendanceForm({
  staff,
  assignments,
  busy,
  run,
  say,
}: {
  staff: View["staff"];
  assignments: View["assignments"];
  busy: boolean;
  run: (task: () => Promise<void>, success: string) => Promise<void>;
  say: (en: string, hi: string, mr: string) => string;
}) {
  return (
    <form
      className="authority-form"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        void run(async () => {
          if (!await call({
            contract: "attendance",
            action: form.get("attendanceAction"),
            staffId: form.get("staffId"),
            assignmentId: form.get("assignmentId") || undefined,
            workDate: form.get("workDate"),
            source: form.get("source"),
            evidence: form.get("evidence"),
          })) throw new Error("Denied");
        }, say("Physical attendance verified", "भौतिक उपस्थिति सत्यापित", "प्रत्यक्ष हजेरी पडताळली"));
      }}
    >
      <label>{say("Record type", "रिकॉर्ड प्रकार", "नोंदीचा प्रकार")}
        <select name="attendanceAction">
          <option value="attendance_verify">Verify presence</option>
          <option value="absence_record">Unexpected absence</option>
        </select>
      </label>
      <label>{say("Staff", "कर्मचारी", "कर्मचारी")}
        <select name="staffId" required>
          {staff.filter((member) => member.active).map((member) => <option key={member.staffId} value={member.staffId}>{member.fullName} · {member.employeeId}</option>)}
        </select>
      </label>
      <label>{say("Assignment", "नियुक्ति", "नियुक्ती")}
        <select name="assignmentId"><option value="">—</option>{assignments.map((assignment) => <option key={assignment.id} value={assignment.id}>{assignment.title}</option>)}</select>
      </label>
      <label>{say("Service date", "सेवा तिथि", "सेवा तारीख")}<input name="workDate" type="date" required /></label>
      <label>{say("Physical evidence", "भौतिक प्रमाण", "प्रत्यक्ष पुरावा")}<input name="source" defaultValue="in_person_review" required /></label>
      <label>{say("Evidence reference", "प्रमाण संदर्भ", "पुरावा संदर्भ")}<input name="evidence" required autoComplete="off" /></label>
      <button className="action" disabled={busy}>{say("Verify presence", "उपस्थिति सत्यापित करें", "हजेरी पडताळा")}</button>
    </form>
  );
}

function AttendanceCorrectionForm({
  attendance,
  busy,
  run,
  say,
}: {
  attendance: View["attendance"];
  busy: boolean;
  run: (task: () => Promise<void>, success: string) => Promise<void>;
  say: (en: string, hi: string, mr: string) => string;
}) {
  return (
    <form
      className="authority-form"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        void run(async () => {
          if (!await call({
            contract: "attendance",
            action: "attendance_correct",
            id: form.get("recordId"),
            status: form.get("status"),
            evidence: form.get("evidence"),
            reason: form.get("reason"),
          })) throw new Error("Denied");
        }, say("Attendance correction recorded with independent review", "स्वतंत्र समीक्षा के साथ उपस्थिति सुधार दर्ज", "स्वतंत्र पुनरावलोकनासह हजेरी दुरुस्ती नोंदवली"));
      }}
    >
      <label>{say("Attendance record", "उपस्थिति रिकॉर्ड", "हजेरी नोंद")}
        <select name="recordId" required>
          {attendance.map((record) => <option key={record.id} value={record.id}>{record.workDate} · {record.status}</option>)}
        </select>
      </label>
      <label>{say("Corrected state", "सुधारित स्थिति", "दुरुस्त केलेली स्थिती")}
        <select name="status"><option value="present">Present</option><option value="absent">Absent</option></select>
      </label>
      <label>{say("Independent evidence", "स्वतंत्र प्रमाण", "स्वतंत्र पुरावा")}<input name="evidence" required autoComplete="off" /></label>
      <label>{say("Correction reason", "सुधार कारण", "दुरुस्तीचे कारण")}<input name="reason" required maxLength={300} /></label>
      <button className="action secondary" disabled={busy}>{say("Record correction", "सुधार दर्ज करें", "दुरुस्ती नोंदवा")}</button>
    </form>
  );
}

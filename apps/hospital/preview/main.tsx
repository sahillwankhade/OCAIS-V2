import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { useAuthLanguage } from "@ocaise/apps-shared/auth-localization";
import "@ocaise/ui/src/styles.css";
import "../src/app/hospital.css";
import { StaffHeader, Workspace, words, type Role } from "../src/app/workspace";
import { Reception } from "./reception";
import "./reception.css";
import "./doctor.css";
import { DoctorWorkspace } from "./doctor";
import { Administrator } from "./admin";
import { facilities } from "./overview";

import { roster, allowedRoles } from "./configuration";
import { Clinic, newDay } from "./clinic";
function selection() {
  const params = new URLSearchParams(location.search);
  const value = params.get("role");
  const role: Role =
    value === "doctor" || value === "receptionist" ? value : "admin";
  return {
    role,
    staff: params.get("staff"),
    site:
      params.get("site") === "solo"
        ? ("solo" as const)
        : params.get("site") === "b"
          ? ("b" as const)
          : ("a" as const),
  };
}

function Preview() {
  const [selectionState, setContext] = useState(selection);
  const [offline, setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    const restore = () => setContext(selection());
    const network = () => setOffline(!navigator.onLine);
    window.addEventListener("popstate", restore);
    window.addEventListener("online", network);
    window.addEventListener("offline", network);
    return () => {
      window.removeEventListener("popstate", restore);
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
    };
  }, []);
  return (
    <Branch
      key={
        selectionState.site +
        String(new URLSearchParams(location.search).get("sample") === "setup")
      }
      selectionState={selectionState}
      offline={offline}
      onChange={() => setContext(selection())}
    />
  );
}
function Branch({
  selectionState,
  offline,
  onChange,
}: {
  selectionState: ReturnType<typeof selection>;
  offline: boolean;
  onChange: () => void;
}) {
  const { language, t } = useAuthLanguage(),
    say = words(language);

  const { site, role: requested, staff } = selectionState;
  const base = facilities[site];
  const [members, setMembers] = useState(() => roster(base));
  const [day] = useState(() =>
    newDay(
      base,
      members,
      new URLSearchParams(location.search).get("sample") === "setup",
    ),
  );
  day.members = members;
  const identities = members.filter((m) => allowedRoles(m).length > 0);
  const defaultId = { admin: "ADM01", doctor: "D01", receptionist: "R01" }[
    requested
  ];
  const viewer = identities.find(
    (m) => m.id === (staff ?? (site === "solo" ? "C01" : defaultId)),
  );
  const sample = new URLSearchParams(location.search);
  if (!viewer)
    return (
      <main className="oc">
        <a href={"?site=" + site + "&role=admin"}>
          {say(
            "Context unavailable · choose a sample",
            "संदर्भ अनुपलब्ध · नमूना चुनें",
            "संदर्भ उपलब्ध नाही · नमुना निवडा",
          )}
        </a>
      </main>
    );
  const grants = allowedRoles(viewer);
  const role = grants.includes(requested) ? requested : grants[0];
  const collector =
    role === "receptionist" && base.collector && !!viewer.collector;
  const doctors = base.doctors.map((d, i) => ({
    ...d,
    cabin: members.find((m) => m.assignment === i)?.cabin ?? d.cabin,
  }));
  const facility =
    role === "doctor"
      ? { ...base, doctors: [doctors[viewer.assignment!]] }
      : role === "receptionist"
        ? { ...base, doctors, collector, receptionist: viewer.name }
        : base;
  const names = {
    admin: say("Administrator", "प्रशासक", "प्रशासक"),
    doctor: say("Doctor", "डॉक्टर", "डॉक्टर"),
    receptionist: t("Receptionist"),
  };
  function change(key: string, value: string) {
    if (offline) return;
    const params = new URLSearchParams({ role, site });
    if (key === "staff") {
      const person = identities.find((m) => m.id === value);
      if (!person) return;
      params.set("role", allowedRoles(person)[0]);
      params.set("staff", value);
    } else if (key === "role") {
      if (!grants.includes(value as Role)) return;
      params.set("staff", viewer!.id);
      params.set("role", value);
    } else {
      params.set("site", value);
      if (value === "solo") params.set("role", "admin");
    }
    history.pushState(null, "", "?" + params);
    onChange();
  }
  return (
    <div className="oc hospital">
      <StaffHeader>
        <strong className="sample-label">
          {say("Sample only", "केवल नमूना", "फक्त नमुना")}
        </strong>
      </StaffHeader>
      <Clinic.Provider value={day}>
        <Workspace
          key={site + role + viewer.id}
          hospital={facility.name}
          role={role}
          showCollections={collector}
          controls={
            <div className="sample-tools">
              <label>
                {say("Sample facility", "नमूना अस्पताल", "नमुना रुग्णालय")}
                <select
                  disabled={offline}
                  value={site}
                  onChange={(e) => change("site", e.target.value)}
                >
                  {Object.entries(facilities).map(([key, f]) => (
                    <option key={key} value={key}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {say("Sample identity", "नमूना पहचान", "नमुना ओळख")}
                <select
                  disabled={offline}
                  value={viewer.id}
                  onChange={(e) => change("staff", e.target.value)}
                >
                  {identities.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m === viewer || role === "admin" ? m.name + " · " : ""}
                      {m.id}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {say("Sample role", "नमूना भूमिका", "नमुना भूमिका")}
                <select
                  disabled={offline}
                  value={role}
                  onChange={(e) => change("role", e.target.value)}
                >
                  {grants.map((r) => (
                    <option key={r} value={r}>
                      {names[r]}
                    </option>
                  ))}
                </select>
              </label>
              {role !== requested && (
                <span role="alert">
                  {say("Role unavailable", "भूमिका अनुपलब्ध", "भूमिका उपलब्ध नाही")}
                </span>
              )}
              <span role="status">
                {offline
                  ? say(
                      "Offline · sample only",
                      "ऑफ़लाइन · केवल नमूना",
                      "ऑफलाइन · फक्त नमुना",
                    )
                  : say("Snapshot", "नमूना", "नमुना")}{" "}
                · 13 Dec 2026 · 10:10 AM IST
              </span>
            </div>
          }
        >
          {role === "receptionist"
            ? (page: string) => (
                <Reception
                  actor={viewer.id}
                  page={page}
                  facility={facility}
                  offline={offline}
                />
              )
            : role === "doctor"
              ? (page: string) => (
                  <DoctorWorkspace
                    page={page}
                    facility={facility}
                    offline={offline}
                  />
                )
              : (page: string) => (
                  <Administrator
                    {...{ members, setMembers, viewer }}
                    page={page}
                    facility={facility}
                    offline={offline}
                    finance={site === "a" && sample.get("sample") === "finance"}
                    setup={site !== "solo" && sample.get("sample") === "setup"}
                  />
                )}
        </Workspace>
      </Clinic.Provider>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Preview />);

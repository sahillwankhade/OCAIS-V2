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

function selection() {
  const params = new URLSearchParams(location.search);
  const value = params.get("role");
  const role: Role =
    value === "doctor" || value === "receptionist" ? value : "admin";
  return {
    role,
    site: params.get("site") === "b" ? ("b" as const) : ("a" as const),
  };
}

function Preview() {
  const { language, t } = useAuthLanguage(),
    say = words(language);
  const [{ role, site }, setContext] = useState(selection);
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
  const facility = facilities[site];
  const collector = role === "receptionist" && facility.collector;
  const sample = new URLSearchParams(location.search);
  function change(key: string, value: string) {
    const params = new URLSearchParams({ role, site });
    params.set(key, value);
    history.pushState(null, "", "?" + params);
    setContext(selection());
  }
  return (
    <div className="oc hospital">
      <StaffHeader>
        <strong className="sample-label">
          {say("Sample only", "केवल नमूना", "फक्त नमुना")}
        </strong>
      </StaffHeader>
      <Workspace
        key={site + role}
        hospital={facility.name}
        role={role}
        showCollections={collector}
        controls={
          <div className="sample-tools">
            <label>
              {say("Sample facility", "नमूना अस्पताल", "नमुना रुग्णालय")}
              <select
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
              {say("Sample role", "नमूना भूमिका", "नमुना भूमिका")}
              <select
                value={role}
                onChange={(e) => change("role", e.target.value)}
              >
                <option value="admin">
                  {say("Administrator", "प्रशासक", "प्रशासक")}
                </option>
                <option value="receptionist">{t("Receptionist")}</option>
                <option value="doctor">
                  {say("Doctor", "डॉक्टर", "डॉक्टर")}
                </option>
              </select>
            </label>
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
              <Reception page={page} facility={facility} offline={offline} />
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
                  page={page}
                  facility={facility}
                  offline={offline}
                  finance={site === "a" && sample.get("sample") === "finance"}
                  setup={sample.get("sample") === "setup"}
                />
              )}
      </Workspace>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Preview />);

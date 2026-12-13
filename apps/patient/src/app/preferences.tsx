"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  Surface,
  Settings,
  copy,
  languages,
  type Preferences,
} from "@ocaise/ui";
import { useAuthLanguage } from "@ocaise/apps-shared/auth-localization";
import { Icon } from "./icons";
import { localize } from "./copy";

const key = "ocais-patient-display";
const defaults = { senior: false, low: false, scale: 100 } as const;
type Display = Omit<Preferences, "locale">;
const Context = createContext<{
  prefs: Preferences;
  update: (value: Preferences) => void;
  offline: boolean;
  ready: boolean;
}>({
  prefs: { ...defaults, locale: "en" },
  update: () => {},
  offline: false,
  ready: false,
});

export const usePatient = () => useContext(Context);

function readDisplay(): Display {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "{}");
    return {
      senior: value.senior === true,
      low: value.low === true,
      scale: value.scale === 125 || value.scale === 150 ? value.scale : 100,
    };
  } catch {
    return defaults;
  }
}

export function PatientPreferences({ children }: { children: ReactNode }) {
  const { language: locale, ready, choose } = useAuthLanguage();
  const [display, setDisplay] = useState<Display>(defaults);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const connection = () => setOffline(!navigator.onLine);
    const sync = (event: StorageEvent) => {
      if (event.key === key || event.key === null) setDisplay(readDisplay());
    };
    connection();
    setDisplay(readDisplay());
    window.addEventListener("online", connection);
    window.addEventListener("offline", connection);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("online", connection);
      window.removeEventListener("offline", connection);
      window.removeEventListener("storage", sync);
    };
  }, []);
  function update({ locale: next, senior, scale, low }: Preferences) {
    if (next !== locale) choose(next);
    const flags = { senior, scale, low };
    setDisplay(flags);
    try {
      localStorage.setItem(key, JSON.stringify(flags));
    } catch {
      /* Tab only if storage is blocked. */
    }
  }
  const prefs = { ...display, locale };
  return (
    <Context.Provider value={{ prefs, update, offline, ready }}>
      <Surface prefs={prefs}>{children}</Surface>
    </Context.Provider>
  );
}

export function Language() {
  const { prefs, update, ready } = usePatient();
  return (
    <label className="patient-language">
      <Icon name="language" size={21} />
      <select
        name="patient-language"
        aria-label={copy(prefs.locale).language}
        value={prefs.locale}
        disabled={!ready}
        onChange={(e) =>
          update({ ...prefs, locale: e.target.value as Preferences["locale"] })
        }
      >
        {Object.entries(languages).map(([value, label]) => (
          <option key={value} lang={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function PreferenceControls() {
  const { prefs, update } = usePatient();
  const t = localize(prefs.locale);
  return (
    <div className="stack preferences">
      <p>
        {t(
          "These settings apply on this device. Anyone can enlarge text. Senior Citizen Mode (60+) also simplifies navigation.",
          "ये सेटिंग इस डिवाइस पर लागू होती हैं। कोई भी अक्षर बड़े कर सकता है। वरिष्ठ नागरिक मोड (60+) नेविगेशन भी सरल करता है।",
          "या सेटिंग्ज या डिव्हाइसवर लागू होतात. कोणीही अक्षरे मोठी करू शकते. ज्येष्ठ नागरिक मोड (60+) नेव्हिगेशनही सोपे करतो.",
        )}
      </p>
      <Settings value={prefs} onChange={update} />
      <small>
        {t(
          "Low data turns off decorative movement and artwork. Important messages stay visible.",
          "कम डेटा मोड में सजावटी चित्र और गतिविधि बंद होती है। ज़रूरी संदेश दिखते रहते हैं।",
          "कमी डेटा मोडमध्ये सजावटीची चित्रे आणि हालचाल बंद होते. महत्त्वाचे संदेश दिसत राहतात.",
        )}
      </small>
    </div>
  );
}

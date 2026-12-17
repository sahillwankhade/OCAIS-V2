"use client";
import { useEffect, useState } from "react";
import { Dialog, Settings, type Preferences } from "./components";
import { copy, type Locale } from "./copy";
const key = "ocais-reading-v1";
const defaults = { scale: 100, senior: false, low: false } as const;
type Reading = Omit<Preferences, "locale">;
function read(): Reading {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "{}");
    return {
      scale: value.scale === 125 || value.scale === 150 ? value.scale : 100,
      senior: value.senior === true,
      low: value.low === true,
    };
  } catch {
    return defaults;
  }
}
export function ReadingControls({ locale }: { locale: Locale }) {
  const [value, set] = useState<Reading>(defaults);
  const t = copy(locale);
  useEffect(() => {
    const sync = () => set(read());
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  useEffect(() => {
    const root = document.documentElement.dataset;
    root.reading = String(Math.max(value.senior ? 125 : 100, value.scale));
    root.comfort = String(value.senior);
    root.economy = String(value.low);
    return () => {
      delete root.reading;
      delete root.comfort;
      delete root.economy;
    };
  }, [value]);
  const modes = [
    value.senior ? t.senior : "",
    value.low ? t.low : "",
    value.scale > 100 ? value.scale + "%" : "",
  ].filter(Boolean);
  return (
    <Dialog
      trigger={modes.join(" · ") || t.settings}
      title={t.settings}
      close={t.close}
    >
      {() => (
        <Settings
          showLanguage={false}
          value={{ ...value, locale }}
          onChange={({ scale, senior, low }) => {
            const next = { scale, senior, low };
            set(next);
            try {
              localStorage.setItem(key, JSON.stringify(next));
            } catch {
              /* Session-only controls still work. */
            }
          }}
        />
      )}
    </Dialog>
  );
}

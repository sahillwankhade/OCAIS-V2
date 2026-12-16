import { useState, useEffect, type ReactNode } from "react";
import { station, change, time, type Portal } from "./station";
import { ReadingControls } from "../../../packages/ui/src/reading";
import { Brand } from "../../../packages/ui/src/components";
import "./station.css";
export function useStation(portal: Portal) {
  const [s, set] = useState(() => station(portal)),
    [lang, L] = useState(0);
  const t = (en: string, hi: string, mr: string) => [en, hi, mr][lang];
  const move = (action: string) => set((prev) => change(prev, action));
  useEffect(() => {
    const offline = () => move("offline"),
      online = () => move("stale");
    if (!navigator.onLine) offline();
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    const timer = setTimeout(
      () => move("expired"),
      Math.max(0, s.expires - Date.now()),
    );
    return () => {
      clearTimeout(timer);
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
    };
  }, [s.expires]);
  const status =
    s.status === "revoked"
      ? t("Device revoked", "डिवाइस निरस्त", "उपकरण रद्द")
      : s.status === "expired" || Date.now() >= s.expires
        ? t("Lease expired", "अनुमति समाप्त", "मुदत संपली")
        : s.connection === "offline"
          ? t("Offline", "ऑफ़लाइन", "ऑफलाइन")
          : s.connection === "stale"
            ? t("Stale snapshot", "पुरानी जानकारी", "जुनी माहिती")
            : s.revision > 0
              ? t("Connection restored", "कनेक्शन बहाल", "जोडणी पूर्ववत")
              : t("Connected", "जुड़ा हुआ", "जोडलेले");
  const live =
    s.status === "active" &&
    s.connection === "online" &&
    Date.now() < s.expires;
  const header = (
    <header>
      <Brand />
      <b>{s.hospital}</b>
      <span className="sync" role="status">
        {status} · {t("Synced", "अंतिम अपडेट", "शेवटचे अद्यतन")} {time(s.synced)}
      </span>
      <select
        aria-label={t("Language", "भाषा", "भाषा")}
        value={lang}
        onChange={(e) => {
          L(+e.target.value);
          document.documentElement.lang = ["en", "hi", "mr"][+e.target.value];
        }}
      >
        {["English", "हिन्दी", "मराठी"].map((x, i) => (
          <option value={i} key={i} lang={["en", "hi", "mr"][i]}>
            {x}
          </option>
        ))}
      </select>
      <ReadingControls locale={lang === 0 ? "en" : lang === 1 ? "hi" : "mr"} />
    </header>
  );
  const refresh = () => move(navigator.onLine ? "online" : "offline");
  const reconnect =
    s.status === "active" && !live ? (
      <button onClick={refresh}>
        {t(
          "Reconnect and refresh",
          "फिर जोड़ें और अपडेट करें",
          "पुन्हा जोडा आणि अद्ययावत करा",
        )}
      </button>
    ) : null;
  const controls = (children?: ReactNode) => (
    <details className="station">
      <summary>
        {t("Station settings", "स्टेशन सेटिंग", "केंद्र सेटिंग")} · {s.name} ·{" "}
        {s.location}
      </summary>
      <div className="settings">
        <p>
          {s.portal.toUpperCase()} · {s.hospital} ·{" "}
          {s.leases.map((x) => x.assignment).join(" / ")} ·{" "}
          {s.status === "active" ? t("Active", "सक्रिय", "सक्रिय") : status} ·{" "}
          {t("Lease ends", "अनुमति समाप्ति", "मुदत समाप्ती")}{" "}
          {new Date(s.expires).toLocaleDateString(
            ["en-IN", "hi-IN", "mr-IN"][lang],
            { timeZone: "Asia/Kolkata", dateStyle: "medium" },
          )}{" "}
          {time(s.expires)}
        </p>
        <div className="tools">
          {(["name", "location"] as const).map((k) => (
            <label key={k}>
              {k === "name"
                ? t("Station name", "स्टेशन नाम", "केंद्राचे नाव")
                : t("Location", "स्थान", "ठिकाण")}
              <input
                disabled={!live}
                maxLength={36}
                value={s[k]}
                onChange={(e) => set({ ...s, [k]: e.target.value })}
              />
            </label>
          ))}
        </div>
        <div className="tools">
          {[
            t("Disconnect", "डिस्कनेक्ट", "संपर्क तोडा"),
            t("Simulate stale", "पुरानी स्थिति", "जुनी स्थिती"),
            t("Expire lease", "अवधि समाप्त करें", "मुदत संपवा"),
            t("Revoke device", "डिवाइस निरस्त करें", "उपकरण रद्द करा"),
          ].map((x, i) => (
            <button
              key={i}
              disabled={!live}
              onClick={() =>
                move(["offline", "stale", "expired", "revoked"][i])
              }
            >
              {x}
            </button>
          ))}
        </div>
        {children}
        <p>
          {t(
            "Synthetic only · Target 2 s, fallback 10 s. No live feed.",
            "केवल नमूना · लक्ष्य २ सेकंड, विकल्प १० सेकंड। लाइव नहीं।",
            "फक्त नमुना · लक्ष्य २ सेकंद, पर्याय १० सेकंद. थेट सेवा नाही.",
          )}
        </p>
      </div>
    </details>
  );
  return { s, t, lang, live, header, reconnect, refresh, controls, status };
}

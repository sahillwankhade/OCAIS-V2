import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { useStation } from "../../shared/preview/controls";
import { arrivals, samples, scan } from "./arrival";
import "./scan.css";
function Scan() {
  const { s, t, live, header, reconnect, controls, status } =
    useStation("scan");
  const [ledger] = useState(arrivals),
    [sample, S] = useState<string>("A46"),
    [camera, C] = useState(0),
    [entry, setEntry] = useState({ revision: 0, value: "" }),
    [feedback, F] = useState({ revision: 0, key: "" });
  const focus = useRef<HTMLButtonElement>(null);
  const messages: Record<string, string> = {
    success: t("Arrival verified", "आगमन सत्यापित", "आगमन पडताळले"),
    duplicate: t("Already checked in", "आगमन पहले दर्ज है", "आगमन आधीच नोंदले आहे"),
    foreign: t(
      "Wrong hospital or station",
      "गलत अस्पताल या स्टेशन",
      "चुकीचे रुग्णालय किंवा केंद्र",
    ),
    invalid: t(
      "Invalid QR or reference",
      "अमान्य क्यूआर या संदर्भ",
      "अवैध क्यूआर किंवा संदर्भ",
    ),
    day: t(
      "Different consultation day",
      "परामर्श की तारीख अलग है",
      "तपासणीची तारीख वेगळी आहे",
    ),
    expired: t(
      "QR expired · Request a fresh code",
      "क्यूआर समाप्त · नया कोड लें",
      "क्यूआरची मुदत संपली · नवीन कोड घ्या",
    ),
    cancelled: t("Appointment cancelled", "अपॉइंटमेंट रद्द", "भेट रद्द"),
    completed: t("Consultation completed", "परामर्श पूरा हुआ", "तपासणी पूर्ण"),
    held: t(
      "On hold · Staff must verify return",
      "होल्ड पर · कर्मचारी वापसी जाँचें",
      "प्रतीक्षेत · कर्मचारी परत आल्याची खात्री करतील",
    ),
    missed: t(
      "Missed call · Ask staff for recall",
      "बारी छूटी · कर्मचारी से संपर्क करें",
      "क्रम चुकला · कर्मचाऱ्यांना भेटा",
    ),
    locked: status,
    denied: t(
      "Camera permission denied",
      "कैमरे की अनुमति नहीं",
      "कॅमेऱ्याची परवानगी नाही",
    ),
    unavailable: t("Camera unavailable", "कैमरा उपलब्ध नहीं", "कॅमेरा उपलब्ध नाही"),
    failed: t(
      "Scan failed · Try again",
      "स्कैन असफल · फिर प्रयास करें",
      "स्कॅन अयशस्वी · पुन्हा प्रयत्न करा",
    ),
  };
  const manual = entry.revision === s.revision ? entry.value : "";
  const M = (value: string) => setEntry({ revision: s.revision, value });
  const result = live && feedback.revision === s.revision ? feedback.key : "";
  const cameraError = ["", "denied", "unavailable", "failed"][camera];
  const verify = (manualEntry = false) => {
    const key =
      !manualEntry && cameraError
        ? cameraError
        : scan(s, ledger, manualEntry ? manual : sample);
    F({ key, revision: s.revision });
    M("");
  };
  return (
    <div className="oc kiosk scan">
      {header}
      <main>
        <p className="eyebrow">
          {t("Scan · Synthetic preview", "स्कैन · नमूना", "स्कॅन · नमुना")}
        </p>
        <h1>{t("Verify arrival", "आगमन जाँचें", "आगमन पडताळा")}</h1>
        <p>
          {t(
            "Scanning is optional. Booking already places you in the queue.",
            "स्कैन वैकल्पिक है। बुकिंग से ही कतार में स्थान मिलता है।",
            "स्कॅन ऐच्छिक आहे. नोंदणीनेच रांगेत स्थान मिळते.",
          )}
        </p>
        {!live && (
          <div className="notice" role="alert">
            {status} ·{" "}
            {t(
              "Read only. Ask reception for help.",
              "केवल पढ़ें। रिसेप्शन से मदद लें।",
              "फक्त वाचन. स्वागत कक्षात मदत घ्या.",
            )}
            {reconnect}
          </div>
        )}
        <div className="panels">
          <section>
            <div className="camera">
              <svg
                aria-hidden="true"
                viewBox="0 0 160 130"
                fill="none"
                stroke="currentColor"
                strokeWidth="4"
                strokeLinecap="round"
              >
                <path
                  d="M5 35V6H35M125 6H155V35M5 95V124H35M125 124H155V95"
                  stroke="#8ee1b3"
                />
                <g strokeWidth="6">
                  <path d="M48 33h23v23H48zM89 33h23v23H89zM48 74h23v23H48zM90 74h10v12h12M90 97h7M112 97h1" />
                </g>
                <path stroke="#8ee1b3" d="M16 65H144" />
              </svg>
              {!live
                ? status
                : cameraError
                  ? messages[cameraError]
                  : t(
                      "Centre the QR inside the frame",
                      "क्यूआर को फ्रेम के बीच रखें",
                      "क्यूआर चौकटीच्या मध्यभागी ठेवा",
                    )}
            </div>
            <button
              ref={focus}
              className="primary"
              disabled={!live}
              onClick={() => verify()}
            >
              {t("Simulate scan", "नमूना स्कैन", "नमुना स्कॅन")} · {sample}
            </button>
          </section>
          <section>
            <h2>{t("Manual reference", "संदर्भ दर्ज करें", "संदर्भ नोंदवा")}</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                verify(true);
              }}
            >
              <label>
                {t("Sample reference", "नमूना संदर्भ", "नमुना संदर्भ")}
                <input
                  key={s.revision}
                  autoComplete="off"
                  required
                  maxLength={20}
                  disabled={!live}
                  value={live ? manual : ""}
                  placeholder="A46"
                  onChange={(e) => M(e.target.value)}
                />
              </label>
              <button disabled={!live || !manual.trim()}>
                {t("Verify reference", "संदर्भ जाँचें", "संदर्भ तपासा")}
              </button>
            </form>
            <div
              role="status"
              aria-label={t("Result", "परिणाम", "निकाल")}
              aria-live="polite"
              className={
                result && !["success", "duplicate"].includes(result)
                  ? "notice"
                  : "response"
              }
            >
              {live
                ? messages[result] ||
                  t("Ready for a sample", "नमूने के लिए तैयार", "नमुन्यासाठी तयार")
                : status}
            </div>
            <div className="tools">
              <button
                disabled={!live}
                onClick={() => {
                  C(0);
                  F({ revision: s.revision, key: "" });
                  focus.current?.focus();
                }}
              >
                {t("Retry", "फिर प्रयास करें", "पुन्हा प्रयत्न")}
              </button>
              <button
                disabled={!live}
                onClick={() => {
                  S("A46");
                  M("");
                  C(0);
                  F({ revision: s.revision, key: "" });
                  focus.current?.focus();
                }}
              >
                {t("Reset", "रीसेट", "रीसेट")}
              </button>
            </div>
          </section>
        </div>
        <p>
          {t(
            "No camera needed. Reception or your doctor can verify arrival and confirm entry separately.",
            "कैमरा ज़रूरी नहीं। रिसेप्शन या डॉक्टर आगमन और प्रवेश अलग से जाँच सकते हैं।",
            "कॅमेरा आवश्यक नाही. स्वागत कक्ष किंवा डॉक्टर आगमन आणि प्रवेश स्वतंत्रपणे तपासू शकतात.",
          )}
        </p>
        {controls(
          <div className="tools">
            <label>
              {t("Sample QR", "नमूना क्यूआर", "नमुना क्यूआर")}
              <select
                disabled={!live}
                value={sample}
                onChange={(e) => {
                  S(e.target.value);
                  F({ revision: s.revision, key: "" });
                }}
              >
                {samples.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              {t("Camera simulation", "कैमरा नमूना", "कॅमेरा नमुना")}
              <select
                disabled={!live}
                value={camera}
                onChange={(e) => C(+e.target.value)}
              >
                {[
                  t("Ready", "तैयार", "तयार"),
                  messages.denied,
                  messages.unavailable,
                  messages.failed,
                ].map((x, i) => (
                  <option key={i} value={i}>
                    {x}
                  </option>
                ))}
              </select>
            </label>
            <button
              disabled={!live}
              onClick={() => {
                ledger.issued = Date.now();
                F({ revision: s.revision, key: "" });
              }}
            >
              {t("Refresh samples", "नए नमूने", "नवीन नमुने")}
            </button>
          </div>,
        )}
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Scan />);

"use client";

import { useAuthLanguage } from "../../../shared/src/auth-localization";
import { MaintenanceNotices } from "../../../shared/src/maintenance-ui";

import { useEffect, useRef, useState, type FormEvent } from "react";

type Detector = { detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]> };
type DetectorConstructor = new (options: { formats: string[] }) => Detector;

export default function ScanHomePage() {
  const { language: locale, choose: setLocale } = useAuthLanguage();
  const t = (en: string, hi: string, mr: string) => ({ en, hi, mr })[locale];
  const [device, setDevice] = useState("");
  const [credential, setCredential] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream>(null);
  const timer = useRef<number>(0);

  function closeCamera() {
    window.clearInterval(timer.current);
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  }
  useEffect(() => () => {
    window.clearInterval(timer.current);
    stream.current?.getTracks().forEach((track) => track.stop());
  }, []);
  async function openCamera() {
    closeCamera();
    const BarcodeDetector = (window as Window & { BarcodeDetector?: DetectorConstructor }).BarcodeDetector;
    if (!BarcodeDetector || !navigator.mediaDevices || !video.current) {
      setMessage(t("Camera scanning is unavailable. Enter the arrival code or ask reception to verify arrival manually.", "कैमरा स्कैन उपलब्ध नहीं है। कोड दर्ज करें या रिसेप्शन पर उपस्थिति सत्यापित कराएं।", "कॅमेरा स्कॅन उपलब्ध नाही. संकेत प्रविष्ट करा किंवा स्वागत कक्षाकडून हजेरी पडताळा."));
      return;
    }
    try {
      const detector = new BarcodeDetector({ formats: ["qr_code"] });
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      if (!video.current) { closeCamera(); return; }
      video.current.srcObject = stream.current;
      await video.current.play();
      let detecting = false;
      timer.current = window.setInterval(async () => {
        if (detecting || !video.current || !stream.current) return;
        detecting = true;
        try {
          const codes = await detector.detect(video.current);
          const valid = codes.find((code) => /^[a-f0-9]{64}$/u.test(code.rawValue));
          if (valid && stream.current) {
            setIdentifier(valid.rawValue);
            setMessage(t("Review the captured code and confirm arrival.", "कैप्चर किए गए कोड की जाँच करके उपस्थिति की पुष्टि करें।", "मिळालेला संकेत तपासा आणि हजेरी निश्चित करा."));
            closeCamera();
          }
        } catch {
          closeCamera();
          setMessage(t("Camera scanning stopped. Manual arrival is available at reception.", "कैमरा स्कैन रुक गया। रिसेप्शन पर उपस्थिति दर्ज करा सकते हैं।", "कॅमेरा स्कॅन थांबला. स्वागत कक्षात हजेरी नोंदवता येते."));
        } finally {
          detecting = false;
        }
      }, 350);
    } catch {
      closeCamera();
      setMessage(t("Camera is unavailable. Ask reception to verify arrival manually.", "कैमरा उपलब्ध नहीं है। रिसेप्शन से उपस्थिति सत्यापित कराएं।", "कॅमेरा उपलब्ध नाही. स्वागत कक्षाकडून हजेरी पडताळा."));
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!navigator.onLine) { setMessage(t("Reconnect before continuing. Manual arrival is available at reception.", "जारी रखने से पहले जुड़ें। रिसेप्शन पर उपस्थिति दर्ज करा सकते हैं।", "पुढे जाण्यापूर्वी पुन्हा जोडा. स्वागत कक्षात हजेरी नोंदवता येते.")); return; }
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/station", {
        method: "POST",
        cache: "no-store",
        headers: {
          "x-ocais-device": device.trim(),
          Authorization: "Bearer " + credential.trim(),
          "x-ocais-scan-identifier": identifier.trim(),
        },
      });
      if (!response.ok) throw new Error("Arrival unavailable");
      const result = await response.json() as { tokenNumber: number };
      const token = String(result.tokenNumber).padStart(3, "0");
      setMessage(t(`Arrival recorded for token ${token}.`, `टोकन ${token} की उपस्थिति दर्ज हुई।`, `टोकन ${token} साठी हजेरी नोंदली.`));
      setIdentifier("");
    } catch {
      setMessage(t("Arrival could not be verified. Reception can check the visit manually.", "उपस्थिति सत्यापित नहीं हुई। रिसेप्शन भेंट की जाँच कर सकता है।", "हजेरी पडताळता आली नाही. स्वागत कक्ष भेट तपासू शकतो."));
    } finally {
      setBusy(false);
    }
  }

  return <main className="mx-auto max-w-lg p-6">
    <h1 className="text-2xl font-bold">{t("Scan arrival", "उपस्थिति स्कैन", "हजेरी स्कॅन")}</h1><MaintenanceNotices key={device || "public"} station locale={locale} device={device} credential={credential} />
    <label>{t("Language", "भाषा", "भाषा")} <select value={locale} onChange={(event) => {
      setLocale(event.target.value as typeof locale);
      setMessage("");
    }}><option value="en">English</option><option value="hi">हिन्दी</option><option value="mr">मराठी</option></select></label>
    <form className="mt-4 grid gap-4" onSubmit={(event) => void submit(event)}>
      <label>{t("Station ID", "स्टेशन आईडी", "स्टेशन आयडी")}<input className="block w-full rounded border p-2" required autoComplete="off" maxLength={36} value={device} onChange={(event) => setDevice(event.target.value)} /></label>
      <label>{t("Station credential", "स्टेशन क्रेडेंशियल", "स्टेशन प्रमाणक")}<input className="block w-full rounded border p-2" required type="password" autoComplete="off" maxLength={64} value={credential} onChange={(event) => setCredential(event.target.value)} /></label>
      <label>{t("Arrival code", "उपस्थिति कोड", "हजेरी संकेत")}<input className="block w-full rounded border p-2" required autoComplete="off" minLength={64} maxLength={64} value={identifier} onChange={(event) => setIdentifier(event.target.value)} /></label>
      <button className="rounded border p-2" type="button" onClick={() => void openCamera()}>{t("Use camera", "कैमरा इस्तेमाल करें", "कॅमेरा वापरा")}</button>
      <video className="max-h-60 w-full" ref={video} muted playsInline aria-label={t("Station camera", "स्टेशन कैमरा", "स्टेशन कॅमेरा")} />
      <button className="rounded border p-2" disabled={busy} type="submit">{t("Confirm arrival", "उपस्थिति की पुष्टि", "हजेरी निश्चित करा")}</button>
    </form>
    <p className="mt-4" role="status">{message}</p>
  </main>;
}

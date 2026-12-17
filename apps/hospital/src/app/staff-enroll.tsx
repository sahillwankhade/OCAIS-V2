"use client";

import { useState, type FormEvent } from "react";
import { useAuthLanguage } from "@ocaise/apps-shared/auth-localization";

async function enroll(body: Record<string, unknown>) {
  const response = await fetch("/api/staff", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-OCAIS-Request": "1" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error("Unavailable");
  return response.json();
}

export function StaffEnrollment() {
  const { language } = useAuthLanguage();
  const say = (en: string, hi: string, mr: string) =>
    ({ en, hi, mr })[language];
  const [challenge, setChallenge] = useState<{
    enrollment: string;
    request: string;
    secret: string;
  }>();
  const [result, setResult] = useState<{
    account: string;
    hospital: string;
  }>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    const form = Object.fromEntries(new FormData(event.currentTarget));
    try {
      if (challenge) {
        await enroll({
          action: "enrollment_finish",
          request: challenge.request,
          enrollment: challenge.enrollment,
          code: form.code,
        }).then(setResult);
        setChallenge(undefined);
      } else {
        const request = crypto.randomUUID();
        const prepared = await enroll({
          action: "enrollment_prepare",
          request,
          invitation: form.invitation,
          pin: form.pin,
        });
        setChallenge({ ...prepared, request });
      }
    } catch {
      setMessage(say(
        "Enrollment could not complete. Use the original invitation once or ask for a replacement.",
        "नामांकन पूरा नहीं हुआ। मूल निमंत्रण एक बार उपयोग करें या नया मंगाएँ।",
        "नोंदणी पूर्ण झाली नाही. मूळ निमंत्रण एकदाच वापरा किंवा नवीन मागा.",
      ));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="entry panel stack">
      <h1>{say("Hospital staff invitation", "अस्पताल कर्मचारी निमंत्रण", "रुग्णालय कर्मचारी निमंत्रण")}</h1>
      <p>
        {say(
          "Initialize your private PIN and authenticator. Invitations are single-use.",
          "अपना निजी पिन और प्रमाणक प्रारंभ करें। निमंत्रण एक बार ही उपयोग होता है।",
          "तुमचा खाजगी पिन आणि प्रमाणक सुरू करा. निमंत्रण एकदाच वापरता येते.",
        )}
      </p>
      {result ? (
        <div className="stack">
          <label>
            {say("Staff account ID", "कर्मचारी खाता आईडी", "कर्मचारी खाते आयडी")}
            <output>{result.account}</output>
          </label>
          <label>
            {say("Hospital ID", "अस्पताल आईडी", "रुग्णालय आयडी")}
            <output>{result.hospital}</output>
          </label>
        </div>
      ) : (
        <form className="stack" onSubmit={submit}>
          {challenge ? (
            <>
              <p>{say("Enter this setup key in your authenticator.", "यह सेटअप कुंजी अपने प्रमाणक में डालें।", "ही सेटअप कळ तुमच्या प्रमाणकात भरा.")}</p>
              <code>{challenge.secret}</code>
              <label>
                {say("Six-digit code", "छह अंकों का कोड", "सहा अंकी कोड")}
                <input name="code" required pattern="[0-9]{6}" autoComplete="one-time-code" />
              </label>
            </>
          ) : (
            <>
              <label>
                {say("Invitation", "निमंत्रण", "निमंत्रण")}
                <input name="invitation" type="password" required autoComplete="off" />
              </label>
              <label>
                {say("New PIN", "नया पिन", "नवीन पिन")}
                <input name="pin" type="password" required pattern="[0-9]{8,16}" autoComplete="new-password" />
              </label>
            </>
          )}
          <button className="action" disabled={busy}>
            {challenge
              ? say("Complete enrollment", "नामांकन पूरा करें", "नोंदणी पूर्ण करा")
              : say("Set up authenticator", "प्रमाणक सेट करें", "प्रमाणक सेट करा")}
          </button>
        </form>
      )}
      <p role="status" aria-live="polite">{message}</p>
      <a href="/login">{say("Sign in", "साइन इन", "प्रवेश करा")}</a>
    </main>
  );
}

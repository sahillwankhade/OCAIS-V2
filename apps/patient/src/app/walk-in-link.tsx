"use client";

import { useId, useState } from "react";
import { Button, type Locale } from "@ocaise/ui";
import { localize } from "./copy";
import { Icon } from "./icons";
import { recordTitles } from "./records";

type LinkState = "invalid" | "pending" | "unavailable" | "linked";

export function WalkInLink({ locale }: { locale: Locale }) {
  const t = localize(locale);
  const titles = recordTitles(locale);
  const inputId = useId();
  const [reference, setReference] = useState("");
  const [state, setState] = useState<LinkState | null>(null);
  const valid = /^WI-\d{4}-\d{4}-\d{3}$/u.test(reference.trim().toUpperCase());

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState(valid ? "pending" : "invalid");
  }

  function showSample(next: LinkState) {
    setReference(
      next === "unavailable" ? "WI-2026-1213-999" : "WI-2026-1213-046",
    );
    setState(next);
  }

  const status =
    state === "invalid"
      ? {
          alert: true,
          title: t(
            "Check the receipt reference",
            "रसीद संदर्भ जाँचें",
            "पावतीचा संदर्भ तपासा",
          ),
          text: t(
            "Use the format WI-2026-1213-046. A receipt reference is a locator, not a sign-in credential.",
            "WI-2026-1213-046 जैसा संदर्भ दर्ज करें। रसीद संदर्भ पहचान का स्थान बताता है, साइन इन का प्रमाण नहीं है।",
            "WI-2026-1213-046 अशा स्वरूपात संदर्भ टाका. पावतीचा संदर्भ नोंद शोधण्यासाठी आहे, साइन इनचा पुरावा नाही.",
          ),
        }
      : state === "unavailable"
        ? {
            alert: true,
            title: t(
              "Reference unavailable",
              "संदर्भ उपलब्ध नहीं",
              "संदर्भ उपलब्ध नाही",
            ),
            text: t(
              "Check the slip or ask reception for help. For privacy, OCAIS does not confirm whether another patient, account or receipt exists.",
              "पर्ची जाँचें या रिसेप्शन से मदद लें। गोपनीयता के लिए OCAIS यह नहीं बताता कि किसी अन्य रोगी, खाते या रसीद का रिकॉर्ड मौजूद है।",
              "पावती तपासा किंवा स्वागत कक्षात मदत मागा. गोपनीयतेसाठी OCAIS इतर रुग्ण, खाते किंवा पावतीची नोंद आहे का हे सांगत नाही.",
            ),
          }
        : state === "linked"
          ? {
              alert: false,
              title: t(
                "Synthetic linked result",
                "नमूना जुड़ा हुआ परिणाम",
                "नमुना जोडलेला निकाल",
              ),
              text: t(
                "This example shows a receipt that passed hospital-assisted identity and ownership verification. No real record was checked or changed.",
                "यह नमूना अस्पताल सहायता वाली पहचान और स्वामित्व जाँच के बाद का परिणाम दिखाता है। कोई वास्तविक रिकॉर्ड जाँचा या बदला नहीं गया।",
                "हा नमुना रुग्णालयाच्या मदतीने ओळख आणि मालकी पडताळल्यानंतरचा निकाल दाखवतो. कोणतीही खरी नोंद तपासली किंवा बदलली नाही.",
              ),
            }
          : state === "pending"
            ? {
                alert: false,
                title: t(
                  "Verification pending",
                  "सत्यापन बाकी है",
                  "पडताळणी प्रलंबित",
                ),
                text: t(
                  "Keep the slip. Hospital staff must verify identity, consent and ownership before this visit can appear in an account. This preview has not contacted a hospital.",
                  "पर्ची संभालकर रखें। खाते में भेट दिखने से पहले अस्पताल कर्मी पहचान, सहमति और स्वामित्व सत्यापित करेंगे। इस नमूने ने किसी अस्पताल से संपर्क नहीं किया।",
                  "पावती जपून ठेवा. खात्यात भेट दिसण्यापूर्वी रुग्णालयातील कर्मचारी ओळख, संमती आणि मालकी पडताळतील. या नमुन्याने कोणत्याही रुग्णालयाशी संपर्क केलेला नाही.",
                ),
              }
            : null;

  return (
    <div className="patient-records walk-in-linker">
      <a className="record-text-link" href="#appointments">
        <Icon name="back" />
        {titles.appointments}
      </a>
      <h1>{t("Link a walk-in visit", "वॉक-इन भेट जोड़ें", "थेट भेट जोडा")}</h1>
      <p>
        {t(
          "Use the receipt or token slip from hospital reception. Linking keeps the same appointment, token, queue place, arrival state and payment history.",
          "अस्पताल रिसेप्शन की रसीद या टोकन पर्ची का उपयोग करें। जोड़ने पर अपॉइंटमेंट, टोकन, कतार में जगह, पहुँच की स्थिति और भुगतान इतिहास वही रहता है।",
          "रुग्णालयाच्या स्वागत कक्षातील पावती किंवा टोकन पावती वापरा. जोडल्यावर भेट, टोकन, रांगेतील जागा, हजेरीची स्थिती आणि देयक इतिहास तोच राहतो.",
        )}
      </p>

      <div className="walk-in-guidance">
        <Icon name="receipt" size={26} />
        <div>
          <strong>
            {t("Where to find it", "संदर्भ कहाँ मिलेगा", "संदर्भ कुठे मिळेल")}
          </strong>
          <p>
            {t(
              "Look near the top of the printed slip or receipt. Never use a one-time code, PIN or password as the reference.",
              "छपी हुई पर्ची या रसीद के ऊपर संदर्भ देखें। संदर्भ के रूप में OTP, PIN या पासवर्ड कभी न डालें।",
              "छापलेल्या पावतीवर वरच्या भागात संदर्भ पहा. संदर्भासाठी OTP, PIN किंवा पासवर्ड कधीही वापरू नका.",
            )}
          </p>
        </div>
      </div>

      <form className="walk-in-form" onSubmit={submit} noValidate>
        <label htmlFor={inputId}>
          {t("Receipt reference", "रसीद संदर्भ", "पावतीचा संदर्भ")}
        </label>
        <p id={`${inputId}-hint`}>
          {t(
            "Example: WI-2026-1213-046",
            "उदाहरण: WI-2026-1213-046",
            "उदाहरण: WI-2026-1213-046",
          )}
        </p>
        <input
          id={inputId}
          name="walk-in-reference"
          value={reference}
          autoComplete="off"
          spellCheck={false}
          maxLength={32}
          aria-describedby={`${inputId}-hint`}
          aria-invalid={state === "invalid"}
          onChange={(event) => {
            setReference(event.currentTarget.value.toUpperCase());
            setState(null);
          }}
        />
        <div>
          <Button type="submit" disabled={!reference.trim()}>
            {t("Check reference", "संदर्भ जाँचें", "संदर्भ तपासा")}
          </Button>
        </div>
      </form>

      {status && (
        <div
          className={`walk-in-result is-${state}`}
          role={status.alert ? "alert" : "status"}
          aria-live={status.alert ? "assertive" : "polite"}
        >
          <strong>{status.title}</strong>
          <p>{status.text}</p>
          {state === "linked" && (
            <div className="walk-in-linked">
              <span>{t("Receipt", "रसीद", "पावती")} · WI-2026-1213-046</span>
              <strong>
                {t("Regular walk-in", "सामान्य वॉक-इन", "सामान्य थेट भेट")} · ₹0 ·{" "}
                {t("Token", "टोकन", "टोकन")} 046
              </strong>
              <p>
                {t(
                  "Dr A · Hospital A · Cabin 3. Appointment identity, token, queue position and history are unchanged. No second appointment, payment or tracking entitlement was created.",
                  "डॉ. A · अस्पताल A · कक्ष 3. अपॉइंटमेंट, टोकन, कतार में जगह और इतिहास वही हैं। दूसरा अपॉइंटमेंट, भुगतान या ट्रैकिंग अधिकार नहीं बनाया गया।",
                  "डॉ. A · रुग्णालय A · कक्ष 3. भेट, टोकन, रांगेतील जागा आणि इतिहास तोच आहे. दुसरी भेट, पेमेंट किंवा ट्रॅकिंग अधिकार तयार झाला नाही.",
                )}
              </p>
            </div>
          )}
        </div>
      )}

      <section
        className="walk-in-verification"
        aria-labelledby="walk-in-verification-heading"
      >
        <h2 id="walk-in-verification-heading">
          {t("How verification works", "सत्यापन कैसे होता है", "पडताळणी कशी होते")}
        </h2>
        <ol>
          <li>
            {t(
              "Hospital staff identify the patient and confirm consent with the actual staff actor recorded.",
              "अस्पताल कर्मी रोगी की पहचान करते हैं और वास्तविक कर्मचारी की प्रविष्टि के साथ सहमति लेते हैं।",
              "रुग्णालयातील कर्मचारी रुग्णाची ओळख पटवतात आणि प्रत्यक्ष कर्मचाऱ्याची नोंद ठेवून संमती घेतात.",
            )}
          </li>
          <li>
            {t(
              "Ownership is checked within the same hospital. A receipt, QR code or phone number alone is not proof.",
              "उसी अस्पताल में स्वामित्व जाँचा जाता है। केवल रसीद, QR कोड या फ़ोन नंबर पर्याप्त प्रमाण नहीं हैं।",
              "त्याच रुग्णालयात मालकी तपासली जाते. फक्त पावती, QR कोड किंवा फोन क्रमांक पुरावा नाही.",
            )}
          </li>
          <li>
            {t(
              "The existing visit is associated once. Invalid or conflicting authorization is not reused.",
              "मौजूदा भेट केवल एक बार जोड़ी जाती है। अमान्य या टकराव वाली अनुमति दोबारा उपयोग नहीं होती।",
              "आधीची भेट एकदाच जोडली जाते. अवैध किंवा विसंगत परवानगी पुन्हा वापरली जात नाही.",
            )}
          </li>
        </ol>
      </section>

      <details className="walk-in-samples">
        <summary>
          {t("Preview sample states", "नमूना स्थितियाँ देखें", "नमुना स्थिती पहा")}
        </summary>
        <div className="row">
          <Button kind="secondary" onClick={() => showSample("pending")}>
            {t("Pending verification", "सत्यापन बाकी", "पडताळणी प्रलंबित")}
          </Button>
          <Button kind="secondary" onClick={() => showSample("linked")}>
            {t("Already linked", "पहले से जुड़ा", "आधीच जोडलेले")}
          </Button>
          <Button kind="secondary" onClick={() => showSample("unavailable")}>
            {t("Unavailable reference", "उपलब्ध नहीं संदर्भ", "उपलब्ध नसलेला संदर्भ")}
          </Button>
        </div>
      </details>

      <p>
        {t(
          "Need a staffed check?",
          "कर्मचारी सहायता चाहिए?",
          "कर्मचाऱ्यांची मदत हवी आहे?",
        )}{" "}
        <a className="record-text-link" href="#support">
          {t(
            "Open hospital-assisted support",
            "अस्पताल सहायता खोलें",
            "रुग्णालय सहाय्य उघडा",
          )}
        </a>
      </p>
      <small>
        {t(
          "This synthetic preview does not claim a receipt, verify ownership, create an entitlement or change an appointment.",
          "यह नमूना रसीद दावा, स्वामित्व सत्यापन, अधिकार या अपॉइंटमेंट में बदलाव नहीं करता।",
          "हा नमुना पावतीचा दावा, मालकी पडताळणी, अधिकार किंवा भेटीत बदल करत नाही.",
        )}
      </small>
    </div>
  );
}

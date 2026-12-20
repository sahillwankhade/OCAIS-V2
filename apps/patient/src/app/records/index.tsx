import { ActionLink, Brand, Button, type Locale } from "@ocaise/ui";
import { common, localize } from "../copy";
import { visitCopy } from "../visit/copy";
import { Icon } from "../icons";
import { Support } from "./support";

type Props = { page: string; locale: Locale; preview: boolean };

export function recordTitles(locale: Locale) {
  const t = localize(locale);
  const { appointments, support } = common(locale);
  return {
    appointments,
    payments: t("Payment history", "भुगतान का इतिहास", "देयकांचा इतिहास"),
    reminders: t(
      "Follow-up reminders",
      "अगली मुलाकात की याद",
      "पुढील भेटीची आठवण",
    ),
    support,
    card: t("Digital Patient Card", "डिजिटल रोगी कार्ड", "डिजिटल रुग्ण कार्ड"),
    family: t("Family profiles", "परिवार की प्रोफ़ाइल", "कुटुंबातील सदस्य"),
    receipt: t("Sample receipt", "नमूना रसीद", "नमुना पावती"),
    favourites: t("Favourites", "पसंदीदा", "आवडते"),
    notifications: t("Notifications", "सूचनाएँ", "सूचना"),
    linkWalkIn: t("Link a walk-in visit", "वॉक-इन भेट जोड़ें", "थेट भेट जोडा"),
  };
}

export function RecordsPages({ page, locale, preview }: Props) {
  const visit = visitCopy(locale);
  const { t, doctor, hospital, specialty, date: today, fee } = visit;
  const titles: Record<string, string> = recordTitles(locale);
  const { payments, reminders } = titles;
  const parent =
    page === "receipt"
      ? "payments"
      : page === "reminders"
        ? "appointments"
        : "profile";
  const service = t("Online appointment", "ऑनलाइन अपॉइंटमेंट", "ऑनलाइन भेट");
  const followUp = visit.format.date.format(
    new Date("2026-12-14T00:00:00+05:30"),
  );
  const care = `${doctor} · ${hospital}`;
  const paymentHelp = (
    <a className="record-text-link" href="#support">
      {t("Get payment help", "भुगतान में मदद लें", "देयकासाठी मदत घ्या")}
    </a>
  );

  function content() {
    switch (page) {
      case "card":
        return (
          <>
            <div className="record-id">
              <div className="bar">
                <Brand />
                <Icon name="card" size={36} />
              </div>
              <div>
                <strong>{t("Sample patient", "नमूना रोगी", "नमुना रुग्ण")}</strong>
                <p>
                  {t(
                    "Preview only. No valid QR code.",
                    "सिर्फ़ नमूना है। कोई मान्य QR कोड नहीं है।",
                    "केवळ नमुना. वैध QR कोड नाही.",
                  )}
                </p>
              </div>
            </div>
            <p>
              {t(
                "Hospital staff can use this card to identify your record. It cannot sign you in, unlock queue tracking or give anyone access to your medical information.",
                "अस्पताल के कर्मचारी इस कार्ड से आपका रिकॉर्ड पहचान सकते हैं। इससे साइन इन नहीं होता, कतार की निजी जानकारी नहीं मिलती और किसी को आपकी स्वास्थ्य जानकारी का अधिकार नहीं मिलता।",
                "रुग्णालयातील कर्मचारी या कार्डाने तुमची नोंद ओळखू शकतात. यामुळे साइन इन करता येत नाही, रांगेतील खाजगी माहिती दिसत नाही आणि कोणालाही तुमच्या आरोग्यविषयक माहितीचा प्रवेश मिळत नाही.",
              )}
            </p>
            <div className="row">
              <Button disabled kind="secondary">
                {t("Revoke QR code", "QR कोड अमान्य करें", "QR कोड रद्द करा")}
              </Button>
              <a className="record-text-link" href="#security">
                {t(
                  "Security and privacy",
                  "सुरक्षा और गोपनीयता",
                  "सुरक्षा आणि गोपनीयता",
                )}
              </a>
            </div>
          </>
        );
      case "family":
        return (
          <>
            <p>
              {t(
                "Each person has a separate profile. Booking for another adult requires permission and gives no access to their medical information.",
                "हर सदस्य की अलग प्रोफ़ाइल है। किसी वयस्क के लिए बुकिंग करने की अनुमति ज़रूरी है। इससे उनकी स्वास्थ्य जानकारी देखने का अधिकार नहीं मिलता।",
                "प्रत्येक सदस्याचे स्वतंत्र प्रोफाइल आहे. दुसऱ्या प्रौढ व्यक्तीसाठी नोंदणी करायला परवानगी हवी. यामुळे त्यांच्या आरोग्यविषयक माहितीचा प्रवेश मिळत नाही.",
              )}
            </p>
            <div className="record-details">
              <details>
                <summary>
                  {t("Member A · Mother", "सदस्य ए · माता", "सदस्य ए · आई")}
                </summary>
                <p>
                  {t("63 years · Female", "63 वर्ष · महिला", "63 वर्षे · स्त्री")}
                </p>
                <p>
                  {t(
                    "Permission to book is pending.",
                    "बुकिंग की अनुमति बाकी है।",
                    "नोंदणीसाठी परवानगी अद्याप मिळालेली नाही.",
                  )}
                </p>
              </details>
              <details>
                <summary>
                  {t("Member B · Son", "सदस्य बी · पुत्र", "सदस्य बी · मुलगा")}
                </summary>
                <p>{t("12 years · Male", "12 वर्ष · पुरुष", "12 वर्षे · पुरुष")}</p>
                <p>
                  {t(
                    "Guardianship must be verified before booking.",
                    "बुकिंग से पहले अभिभावक का सत्यापन ज़रूरी है।",
                    "नोंदणीपूर्वी पालकत्वाची पडताळणी आवश्यक आहे.",
                  )}
                </p>
              </details>
            </div>
            <div>
              <Button disabled kind="secondary">
                {t("Add family member", "सदस्य जोड़ें", "सदस्य जोडा")}
              </Button>
            </div>
          </>
        );
      case "appointments":
        return (
          <>
            <div className="record-current">
              <div className="bar">
                <h2>{care}</h2>
                <strong>{visit.ui.token} 046</strong>
              </div>
              <p>
                {today} · {visit.estimateWait} · {visit.cabin}
              </p>
              <div className="row">
                <ActionLink href="#live">
                  {t("View live visit", "कतार देखें", "रांग पहा")}
                </ActionLink>
                <a className="record-text-link" href="#cancel">
                  {visit.cancel}
                </a>
              </div>
            </div>
            <h2>{t("Past visits", "पिछली मुलाकातें", "मागील भेटी")}</h2>
            <div className="record-line bar">
              <div>
                <strong>{care}</strong>
                <p>
                  {visit.format.date.format(
                    new Date("2026-11-13T10:30:00+05:30"),
                  )}
                </p>
              </div>
              <span>
                {t("Regular walk-in", "सामान्य वॉक-इन", "सामान्य थेट भेट")} ·{" "}
                {visit.free}
              </span>
            </div>
            <div className="patient-links">
              <a href="#link-walk-in">
                <Icon name="receipt" />
                <span>
                  {titles.linkWalkIn}
                  <small>
                    {t(
                      "Use a receipt from hospital reception",
                      "अस्पताल रिसेप्शन की रसीद का उपयोग करें",
                      "रुग्णालयाच्या स्वागत कक्षातील पावती वापरा",
                    )}
                  </small>
                </span>
                <Icon name="chevron" />
              </a>
              <a href="#reminders">
                <Icon name="calendar" />
                <span>{reminders}</span>
                <Icon name="chevron" />
              </a>
              <a href="#payments">
                <Icon name="receipt" />
                <span>{payments}</span>
                <Icon name="chevron" />
              </a>
            </div>
          </>
        );
      case "payments":
        return (
          <>
            <div className="record-line bar">
              <div>
                <strong>{service}</strong>
                <p>
                  {hospital} · {today}
                </p>
              </div>
              <strong>{fee}</strong>
            </div>
            <div className="row">
              <ActionLink href="#receipt">
                {t("View sample receipt", "नमूना रसीद देखें", "नमुना पावती पहा")}
              </ActionLink>
              {paymentHelp}
            </div>
          </>
        );
      case "receipt":
        return (
          <>
            <div className="record-receipt">
              <div className="bar">
                <Brand />
                <strong>DEMO-046</strong>
              </div>
              <p>
                {t(
                  "This example cannot confirm a payment or appointment. No money was collected.",
                  "इस नमूने से भुगतान या अपॉइंटमेंट की पुष्टि नहीं होती। कोई राशि नहीं ली गई।",
                  "या नमुन्याने देयक किंवा भेटीची पुष्टी होत नाही. कोणतीही रक्कम घेतलेली नाही.",
                )}
              </p>
              <dl>
                <div>
                  <dt>{t("Date", "तारीख", "दिनांक")}</dt>
                  <dd>{today}</dd>
                </div>
                <div>
                  <dt>{t("Service", "सेवा", "सेवा")}</dt>
                  <dd>{service}</dd>
                </div>
                <div>
                  <dt>{t("Hospital", "अस्पताल", "रुग्णालय")}</dt>
                  <dd>{hospital}</dd>
                </div>
                <div>
                  <dt>{t("Method", "माध्यम", "पद्धत")}</dt>
                  <dd>UPI</dd>
                </div>
                <div>
                  <dt>
                    {t("OCAIS service fee", "OCAIS सेवा शुल्क", "OCAIS सेवा शुल्क")}
                  </dt>
                  <dd>{fee}</dd>
                </div>
              </dl>
              <p>
                {t(
                  "Includes applicable taxes. No surcharge.",
                  "लागू कर शामिल हैं। कोई अतिरिक्त शुल्क नहीं।",
                  "लागू कर समाविष्ट आहेत. अतिरिक्त शुल्क नाही.",
                )}
              </p>
            </div>
            <div className="row">
              <Button disabled kind="secondary">
                {t("Download PDF", "PDF डाउनलोड करें", "PDF डाउनलोड करा")}
              </Button>
              {paymentHelp}
            </div>
          </>
        );
      case "favourites":
        return (
          <>
            <div className="patient-links">
              <a href="#doctor">
                <Icon name="doctor" />
                <span>
                  {doctor}
                  <small>
                    {specialty} · {hospital}
                  </small>
                </span>
                <Icon name="chevron" />
              </a>
              <a href="#hospital">
                <Icon name="hospital" />
                <span>
                  {hospital}
                  <small>{t("View hospital", "अस्पताल देखें", "रुग्णालय पहा")}</small>
                </span>
                <Icon name="chevron" />
              </a>
            </div>
            <p>
              {t(
                "Open a profile to check availability. You can’t change this sample list.",
                "उपलब्धता देखने के लिए प्रोफ़ाइल खोलें। इस नमूना सूची को बदला नहीं जा सकता।",
                "उपलब्धता पाहण्यासाठी प्रोफाइल उघडा. या नमुना यादीत बदल करता येत नाहीत.",
              )}
            </p>
            <div>
              <ActionLink href="#find" kind="secondary">
                {visit.find}
              </ActionLink>
            </div>
          </>
        );
      case "reminders":
        return (
          <>
            <div className="record-current">
              <h2>{followUp}</h2>
              <strong>{care}</strong>
              <p>
                {t(
                  "Your doctor suggested this date. No appointment is reserved. Check availability on the day of the visit.",
                  "डॉक्टर ने यह तारीख सुझाई है। कोई अपॉइंटमेंट आरक्षित नहीं है। उसी दिन उपलब्धता देखें।",
                  "डॉक्टरांनी ही तारीख सुचवली आहे. कोणतीही भेट राखीव नाही. भेटीच्या दिवशी उपलब्धता पहा.",
                )}
              </p>
            </div>
            <div>
              <ActionLink href="#doctor" kind="secondary">
                {t("View doctor", "डॉक्टर की जानकारी", "डॉक्टरांची माहिती")}
              </ActionLink>
            </div>
          </>
        );
      case "notifications":
        return (
          <div className="patient-links">
            <a href="#live">
              <Icon name="pulse" />
              <span>
                {t(
                  "Five people were ahead of you",
                  "आपसे पहले पाँच लोग थे",
                  "तुमच्या पुढे पाच जण होते",
                )}
                <small>
                  {today} · {visit.when("09:45")} IST
                </small>
              </span>
              <Icon name="chevron" />
            </a>
            <a href="#reminders">
              <Icon name="calendar" />
              <span>
                {reminders}
                <small>
                  {t("Suggested visit", "सुझाई गई मुलाकात", "सुचवलेली भेट")} ·{" "}
                  {followUp}
                </small>
              </span>
              <Icon name="chevron" />
            </a>
          </div>
        );
      case "support":
        return <Support locale={locale} preview={preview} />;
    }
  }
  return (
    <div className="patient-records">
      {page !== "appointments" && (
        <a className="record-text-link" href={`#${parent}`}>
          <Icon name="back" />
          {titles[parent] ?? common(locale).profile}
        </a>
      )}
      <h1>{titles[page]}</h1>
      {content()}
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import { ActionLink, Button, Queue, Steps, type Locale } from "@ocaise/ui";
import { Icon } from "../icons";
import { visitCopy, type VisitCopy } from "./copy";
import { Directory, Profile } from "./directory";

type VisitProps = { page: string; locale: Locale; offline: boolean };
type Beneficiary = "self" | "family";
type BookingState =
  "available" | "full" | "closed" | "absence" | "stale" | "offline";

function beneficiaryLabel(c: VisitCopy, beneficiary: Beneficiary) {
  return beneficiary === "self"
    ? c.t("Sample patient (me)", "नमूना रोगी (मैं)", "नमुना रुग्ण (मी)")
    : c.t("Member A (mother)", "सदस्य ए (माता)", "सदस्य ए (आई)");
}

function Summary({
  c,
  member,
  token = false,
}: {
  c: VisitCopy;
  member: string;
  token?: boolean;
}) {
  return (
    <div className="visit-summary">
      <div className="visit-intro">
        <strong>
          {c.doctor} · {c.specialty}
        </strong>
        <span>
          <Icon name="pin" />
          {c.hospital} · {c.cabin}
        </span>
        <span>
          <Icon name="calendar" />
          {c.date}
        </span>
        <span>
          <Icon name="user" />
          {member}
        </span>
      </div>
      {token && (
        <div className="visit-token">
          {c.token}
          <b>046</b>
        </div>
      )}
    </div>
  );
}

function Booking({
  c,
  beneficiary,
  setBeneficiary,
  offline,
}: {
  c: VisitCopy;
  beneficiary: Beneficiary;
  setBeneficiary: (beneficiary: Beneficiary) => void;
  offline: boolean;
}) {
  const { t, fee, free } = c;
  const [state, setState] = useState<BookingState>("available");
  const effectiveState: BookingState = offline ? "offline" : state;
  const canBook = effectiveState === "available";
  const availability: Record<BookingState, { title: string; text: string }> = {
    available: {
      title: t("Queue open for today", "आज कतार खुली है", "आज रांग खुली आहे"),
      text: t(
        "Sample availability only. Hospital systems confirm the eligible session and capacity.",
        "यह केवल नमूना उपलब्धता है। अस्पताल प्रणाली योग्य सत्र और क्षमता की पुष्टि करती है।",
        "ही केवळ नमुना उपलब्धता आहे. रुग्णालय प्रणाली योग्य सत्र आणि क्षमता पडताळते.",
      ),
    },
    full: {
      title: t(
        "Today’s queue is full",
        "आज की कतार भर गई है",
        "आजची रांग भरली आहे",
      ),
      text: t(
        "You cannot join this queue in this sample. Find another doctor or ask reception about hospital-assisted options.",
        "इस नमूने में आप इस कतार में नहीं जुड़ सकते। दूसरा डॉक्टर खोजें या अस्पताल सहायता के विकल्पों के लिए रिसेप्शन से पूछें।",
        "या नमुन्यात तुम्ही या रांगेत सहभागी होऊ शकत नाही. दुसरा डॉक्टर शोधा किंवा रुग्णालयाच्या मदतीसाठी स्वागत कक्षात विचारा.",
      ),
    },
    closed: {
      title: t(
        "Online booking is closed",
        "ऑनलाइन बुकिंग बंद है",
        "ऑनलाइन नोंदणी बंद आहे",
      ),
      text: t(
        "The consultation session has stopped accepting online bookings. Ask reception about same-day assistance.",
        "परामर्श सत्र अब ऑनलाइन बुकिंग नहीं ले रहा है। उसी दिन की सहायता के लिए रिसेप्शन से पूछें।",
        "तपासणी सत्र आता ऑनलाइन नोंदणी घेत नाही. त्याच दिवशीच्या मदतीसाठी स्वागत कक्षात विचारा.",
      ),
    },
    absence: {
      title: t(
        "Doctor unavailable today",
        "डॉक्टर आज उपलब्ध नहीं हैं",
        "डॉक्टर आज उपलब्ध नाहीत",
      ),
      text: t(
        "This sample blocks booking because the doctor is absent. Find another doctor or ask reception about an approved replacement.",
        "डॉक्टर की अनुपस्थिति के कारण यह नमूना बुकिंग रोकता है। दूसरा डॉक्टर खोजें या स्वीकृत विकल्प के लिए रिसेप्शन से पूछें।",
        "डॉक्टर गैरहजर असल्याने हा नमुना नोंदणी थांबवतो. दुसरा डॉक्टर शोधा किंवा मंजूर पर्यायासाठी स्वागत कक्षात विचारा.",
      ),
    },
    stale: {
      title: t(
        "Availability may be out of date",
        "उपलब्धता पुरानी हो सकती है",
        "उपलब्धता जुनी असू शकते",
      ),
      text: t(
        "The queue snapshot is stale. Check again before trying to join; no token is promised.",
        "कतार की जानकारी पुरानी है। जुड़ने का प्रयास करने से पहले फिर जाँचें; कोई टोकन का वादा नहीं है।",
        "रांगेची माहिती जुनी आहे. सहभागी होण्यापूर्वी पुन्हा तपासा; कोणतेही टोकनचे वचन नाही.",
      ),
    },
    offline: {
      title: t("You are offline", "आप ऑफ़लाइन हैं", "तुम्ही ऑफलाइन आहात"),
      text: t(
        "Availability and checkout require a connection. Reconnect, or ask reception for same-day help.",
        "उपलब्धता और भुगतान के लिए कनेक्शन चाहिए। फिर से जुड़ें या उसी दिन की मदद के लिए रिसेप्शन से पूछें।",
        "उपलब्धता आणि पेमेंटसाठी जोडणी हवी. पुन्हा जोडा किंवा त्याच दिवशीच्या मदतीसाठी स्वागत कक्षात विचारा.",
      ),
    },
  };
  const current = availability[effectiveState];
  return (
    <>
      <Summary c={c} member={beneficiaryLabel(c, beneficiary)} />
      <div
        className="booking-availability"
        data-state={effectiveState}
        role="status"
      >
        <Icon name={canBook ? "pulse" : "clock"} size={26} />
        <div>
          <strong>{current.title}</strong>
          <p>{current.text}</p>
        </div>
      </div>

      <section
        className="booking-queue"
        aria-labelledby="booking-queue-heading"
      >
        <h2 id="booking-queue-heading">
          {t("Today’s shared queue", "आज की साझा कतार", "आजची सामायिक रांग")}
        </h2>
        <div className="booking-queue-facts">
          <div>
            <span>{t("Last called", "अंतिम बुलावा", "शेवटचा पुकारा")}</span>
            <strong>042</strong>
            <small>{c.lastUpdate} IST</small>
          </div>
          <div>
            <span>{t("People ahead", "आपसे पहले", "तुमच्यापुढे")}</span>
            <strong>3</strong>
            <small>
              {t("At last update", "पिछले अपडेट पर", "शेवटच्या अपडेटवर")}
            </small>
          </div>
          <div>
            <span>
              {t("Estimated wait", "अनुमानित प्रतीक्षा", "अंदाजित प्रतीक्षा")}
            </span>
            <strong>{c.estimateWait}</strong>
            <small>{t("After joining", "जुड़ने के बाद", "सहभागी झाल्यानंतर")}</small>
          </div>
        </div>
        <p>
          <strong>
            {t(
              "You cannot choose a consultation time or slot.",
              "आप परामर्श का समय या स्लॉट नहीं चुन सकते।",
              "तुम्ही तपासणीची वेळ किंवा स्लॉट निवडू शकत नाही.",
            )}
          </strong>{" "}
          {t(
            "The hospital assigns the eligible session. Your sequential token is assigned only after verified booking confirmation, and the estimate is guidance, not a guaranteed time.",
            "अस्पताल योग्य सत्र तय करता है। सत्यापित बुकिंग पुष्टि के बाद ही क्रमागत टोकन मिलेगा। अनुमान मार्गदर्शन है, समय की गारंटी नहीं।",
            "रुग्णालय योग्य सत्र ठरवते. पडताळलेल्या नोंदणीच्या पुष्टीनंतरच क्रमाने टोकन मिळते. अंदाज हा मार्गदर्शक आहे, वेळेची हमी नाही.",
          )}
        </p>
      </section>

      <fieldset className="booking-beneficiary">
        <legend>
          {t(
            "Who is this visit for?",
            "यह मुलाकात किसके लिए है?",
            "ही भेट कोणासाठी आहे?",
          )}
        </legend>
        <label>
          <input
            type="radio"
            name="beneficiary"
            value="self"
            checked={beneficiary === "self"}
            onChange={() => setBeneficiary("self")}
          />
          <span>
            <strong>
              {t("Sample patient (me)", "नमूना रोगी (मैं)", "नमुना रुग्ण (मी)")}
            </strong>
            <small>
              {t(
                "Book for your account",
                "अपने खाते के लिए बुक करें",
                "तुमच्या खात्यासाठी नोंदणी करा",
              )}
            </small>
          </span>
        </label>
        <label>
          <input
            type="radio"
            name="beneficiary"
            value="family"
            checked={beneficiary === "family"}
            onChange={() => setBeneficiary("family")}
          />
          <span>
            <strong>
              {t("Member A (mother)", "सदस्य ए (माता)", "सदस्य ए (आई)")}
            </strong>
            <small>
              {t(
                "Authorized family booking. This does not grant medical access.",
                "परिवार के लिए अधिकृत बुकिंग। इससे चिकित्सा जानकारी का अधिकार नहीं मिलता।",
                "कुटुंबासाठी अधिकृत नोंदणी. यामुळे वैद्यकीय माहितीचा प्रवेश मिळत नाही.",
              )}
            </small>
          </span>
        </label>
      </fieldset>

      <div className="booking-fee">
        <div>
          <strong>
            {t("OCAIS service fee", "OCAIS सेवा शुल्क", "OCAIS सेवा शुल्क")}
          </strong>
          <small>
            {t(
              "Includes applicable taxes. Same queue and access as everyone else.",
              "लागू कर शामिल हैं। सभी के समान कतार और पहुँच।",
              "लागू कर समाविष्ट आहेत. सर्वांसारखीच रांग आणि प्रवेश.",
            )}
          </small>
        </div>
        <strong>{fee}</strong>
      </div>
      <p className="visit-warning">{c.noRefund}</p>
      <div className="stack">
        {!canBook && (
          <p>
            {t(
              "Booking is unavailable in this state. Find another doctor or open hospital-assisted support.",
              "इस स्थिति में बुकिंग उपलब्ध नहीं है। दूसरा डॉक्टर खोजें या अस्पताल सहायता खोलें।",
              "या स्थितीत नोंदणी उपलब्ध नाही. दुसरा डॉक्टर शोधा किंवा रुग्णालयाची मदत उघडा.",
            )}
          </p>
        )}
        <div>
          <ActionLink
            href="#checkout"
            disabled={!canBook}
            aria-describedby="booking-action-note"
          >
            {t(
              "Pay ₹20 & Join Queue",
              "₹20 भरें और कतार में जुड़ें",
              "₹20 भरा आणि रांगेत सहभागी व्हा",
            )}
            <Icon name="arrow" />
          </ActionLink>
        </div>
        <small id="booking-action-note">
          {t(
            "Synthetic preview. No payment, reservation or queue token is created.",
            "नमूना पूर्वावलोकन। कोई भुगतान, आरक्षण या कतार टोकन नहीं बनता।",
            "नमुना पूर्वावलोकन. कोणतेही पेमेंट, आरक्षण किंवा रांगेचे टोकन तयार होत नाही.",
          )}
        </small>
        {!canBook && (
          <div className="row">
            <ActionLink href="#find" kind="secondary">
              {t("Find another doctor", "दूसरा डॉक्टर खोजें", "दुसरा डॉक्टर शोधा")}
            </ActionLink>
            <ActionLink href="#support" kind="quiet">
              {t("Hospital-assisted help", "अस्पताल सहायता", "रुग्णालयाची मदत")}
            </ActionLink>
          </div>
        )}
      </div>
      <details className="booking-states">
        <summary>
          {t(
            "Preview availability states",
            "उपलब्धता की अन्य स्थितियाँ देखें",
            "उपलब्धतेच्या इतर स्थिती पहा",
          )}
        </summary>
        <div className="row">
          {(
            [
              ["available", "Queue open", "कतार खुली", "रांग खुली"],
              ["full", "Queue full", "कतार भरी", "रांग भरली"],
              ["closed", "Booking closed", "बुकिंग बंद", "नोंदणी बंद"],
              ["absence", "Doctor absent", "डॉक्टर अनुपस्थित", "डॉक्टर गैरहजर"],
              ["stale", "Stale data", "पुरानी जानकारी", "जुनी माहिती"],
            ] as const
          ).map(([value, en, hi, mr]) => (
            <Button
              key={value}
              kind="secondary"
              aria-pressed={state === value}
              onClick={() => setState(value)}
            >
              {t(en, hi, mr)}
            </Button>
          ))}
        </div>
      </details>
      <div className="visit-notes">
        <h2>
          {t(
            "Prefer to walk in?",
            "सीधे अस्पताल जाना है?",
            "थेट रुग्णालयात जायचे आहे?",
          )}
        </h2>
        <p>
          {t(
            `Ask at reception for a regular walk-in (${free}). Use the slip, display and announcements. Add private tracking for ${fee} and keep your token.`,
            `रिसेप्शन पर सामान्य पंजीकरण (${free}) कराएँ। पर्ची, स्क्रीन और घोषणाओं से बारी जानें। ${fee} में निजी ट्रैकिंग जोड़ने पर टोकन वही रहेगा।`,
            `स्वागत कक्षात नियमित नोंदणी (${free}) करा. पावती, फलक आणि घोषणांवरून तुमचा क्रम कळेल. ${fee} मध्ये खाजगी ट्रॅकिंग घेतले तरी टोकन तेच राहील.`,
          )}
        </p>
        <p>{c.fairness}</p>
      </div>
    </>
  );
}

function Checkout({ c, member }: { c: VisitCopy; member: string }) {
  const { t, fee } = c;
  return (
    <>
      <Summary c={c} member={member} />
      <p className="visit-line">
        <Icon name="clock" />
        {t(
          "Checkout would hold queue capacity for 5 minutes after server confirmation. Nothing is held in this example.",
          "पुष्टि के बाद भुगतान कतार की जगह 5 मिनट तक सुरक्षित रखता है। इस उदाहरण में कुछ भी आरक्षित नहीं है।",
          "पडताळणीनंतर पेमेंट रांगेतील जागा ५ मिनिटे राखीव ठेवते. या उदाहरणात काहीही राखीव नाही.",
        )}
      </p>
      <div className="stack">
        <div className="visit-total">
          <div>
            <strong>
              {t("OCAIS service fee", "OCAIS सेवा शुल्क", "OCAIS सेवा शुल्क")}
            </strong>
            <small>
              {t(
                "Includes applicable taxes. No surcharge.",
                "लागू कर शामिल हैं। कोई अतिरिक्त शुल्क नहीं।",
                "लागू कर समाविष्ट आहेत. अतिरिक्त शुल्क नाही.",
              )}
            </small>
          </div>
          <strong>{fee}</strong>
        </div>
        <p className="visit-warning">{c.noRefund}</p>
        <div className="row">
          <Button disabled>
            {t(`Pay ${fee} by UPI`, `UPI से ${fee} भरें`, `UPI द्वारे ${fee} भरा`)}
          </Button>
          <ActionLink href="#confirmation" kind="secondary">
            {t(
              "View sample confirmation",
              "पुष्टि का नमूना देखें",
              "पुष्टीचा नमुना पाहा",
            )}
          </ActionLink>
          <ActionLink href="#book" kind="quiet">
            {t("Change review", "बुकिंग बदलें", "नोंदणी बदला")}
          </ActionLink>
        </div>
        <p>
          {t(
            "Payments are unavailable. A debit alone does not confirm a booking. If charged twice or unsure, check payment history before trying again.",
            "भुगतान उपलब्ध नहीं है। पैसे कटने से बुकिंग पक्की नहीं होती। दो बार पैसे कटे हों या संदेह हो तो दोबारा प्रयास से पहले भुगतान का इतिहास देखें।",
            "पेमेंट उपलब्ध नाही. फक्त पैसे वजा झाल्याने बुकिंग पक्के होत नाही. दोनदा पैसे वजा झाले किंवा शंका असेल तर पुन्हा प्रयत्न करण्याआधी पेमेंट इतिहास पाहा.",
          )}
        </p>
        <div className="row">
          <ActionLink href="#payments" kind="quiet">
            {t("Payment history", "भुगतान का इतिहास", "देयकांचा इतिहास")}
          </ActionLink>
        </div>
      </div>
    </>
  );
}

function Confirmation({ c, member }: { c: VisitCopy; member: string }) {
  const { t } = c;
  return (
    <>
      <p>{c.example}</p>
      <Summary c={c} member={member} token />
      <p>
        <strong>
          {t(
            "Token-focused confirmation. A live token is assigned once, only after verified payment and authoritative booking confirmation.",
            "यह टोकन-केंद्रित पुष्टि है। सत्यापित भुगतान और आधिकारिक बुकिंग पुष्टि के बाद ही एक बार वास्तविक टोकन मिलेगा।",
            "हे टोकन-केंद्रित पुष्टी आहे. पडताळलेले पेमेंट आणि अधिकृत नोंदणीची पुष्टी झाल्यावरच एकदाच खरे टोकन मिळते.",
          )}
        </strong>{" "}
        {t(
          "Reopening this sample does not create another booking or token.",
          "इस नमूने को फिर खोलने से दूसरी बुकिंग या टोकन नहीं बनता।",
          "हा नमुना पुन्हा उघडल्यास दुसरी नोंदणी किंवा टोकन तयार होत नाही.",
        )}
      </p>
      <p>{c.checkIn}</p>
      <div className="row">
        <ActionLink href="#live">
          {c.live}
          <Icon name="arrow" />
        </ActionLink>
        <ActionLink kind="quiet" href="#cancel">
          {c.cancel}
        </ActionLink>
      </div>
    </>
  );
}

function Cancellation({ c, member }: { c: VisitCopy; member: string }) {
  const { t } = c;
  return (
    <>
      <Summary c={c} member={member} token />
      <div className="stack">
        <h2>
          {t(
            "Cancel this appointment?",
            "यह अपॉइंटमेंट रद्द करें?",
            "ही भेट रद्द करायची आहे का?",
          )}
        </h2>
        <strong className="visit-warning">{c.noRefund}</strong>
        <p>
          {t(
            "Cancelling releases your place and the cancelled token is never reused. To join again today, capacity and a new ₹20 booking would be required.",
            "रद्द करने पर आपकी जगह छूट जाएगी और रद्द किया गया टोकन दोबारा उपयोग नहीं होगा। आज फिर जुड़ने के लिए जगह और नई ₹20 बुकिंग ज़रूरी होगी।",
            "रद्द केल्यास तुमची जागा सोडली जाईल आणि रद्द केलेले टोकन पुन्हा वापरले जात नाही. आज पुन्हा सहभागी होण्यासाठी जागा आणि नवीन ₹20 नोंदणी आवश्यक असेल.",
          )}
        </p>
        <div className="row">
          <ActionLink href="#live">
            {t("Keep appointment", "अपॉइंटमेंट रखें", "भेट कायम ठेवा")}
          </ActionLink>
          <Button kind="danger" disabled>
            {t(
              "Confirm cancellation",
              "रद्द करने की पुष्टि करें",
              "रद्द करण्याची पुष्टी करा",
            )}
          </Button>
        </div>
        <small>{c.example}</small>
      </div>
      <p className="visit-notes">
        {t(
          "If the hospital cancels, ask about a replacement at no additional fee. You decide whether to accept.",
          "अस्पताल रद्द करे तो बिना अतिरिक्त शुल्क दूसरा विकल्प पूछें। इसे स्वीकार करना आपका फैसला है।",
          "रुग्णालयाने भेट रद्द केली तर अतिरिक्त शुल्काशिवाय पर्याय विचारा. तो स्वीकारायचा की नाही हे तुम्ही ठरवा.",
        )}
      </p>
    </>
  );
}

function WaitingRoom({
  c,
  offline,
  locale,
}: {
  c: VisitCopy;
  offline: boolean;
  locale: Locale;
}) {
  const { t } = c;
  const [travel, setTravel] = useState(20);
  const [buffer, setBuffer] = useState(20);
  const departure = c.format.time
    .format(new Date(c.estimateStart.getTime() - (travel + buffer) * 60_000))
    .toUpperCase();
  return (
    <>
      <div className="visit-live">
        <div className="visit-token">
          {c.token}
          <b>046</b>
        </div>
        <div className="visit-intro">
          <strong>
            {c.doctor} · {c.hospital}
          </strong>
          <span>
            {c.date} · {c.estimateWait} · {c.cabin}
          </span>
        </div>
      </div>
      <div>
        <Queue
          locale={locale}
          current="042"
          next={["043", "044", "045", "046"]}
          location={c.cabin}
          connection={offline ? "offline" : "stale"}
          snapshot={{
            current: t("Last called", "अंतिम बुलावा", "शेवटचा पुकारा"),
            next: t("Waiting at last update", "तब प्रतीक्षा में", "तेव्हा प्रतीक्षेत"),
            notice: offline
              ? t(
                  "Offline. Ask reception for your turn.",
                  "ऑफ़लाइन। अपनी बारी के लिए रिसेप्शन से पूछें।",
                  "ऑफलाइन. तुमचा क्रम स्वागत कक्षात विचारा.",
                )
              : t(
                  "Updates paused. Check the display or ask reception.",
                  "अपडेट रुके हुए हैं। स्क्रीन देखें या रिसेप्शन से पूछें।",
                  "अपडेट थांबले आहेत. फलक पाहा किंवा स्वागत कक्षात विचारा.",
                ),
          }}
        />
        <small className="visit-line">
          <Icon name="clock" />
          {t("Sample snapshot", "नमूना जानकारी", "नमुना माहिती")} · {c.lastUpdate}{" "}
          IST
        </small>
      </div>
      <div className="visit-live-facts">
        <div>
          <span>{c.peopleAhead}</span>
          <strong>3</strong>
          <small>{c.atLastUpdate}</small>
        </div>
        <div>
          <span>{c.previousWait}</span>
          <strong>{c.estimateWait}</strong>
          <small>{c.estimate}</small>
        </div>
        <div>
          <span>{c.consultationStatus}</span>
          <strong>{c.waiting}</strong>
          <small>{c.updatesPaused}</small>
        </div>
        <div>
          <span>{c.arrivalStatus}</span>
          <strong>{c.checkInRequired}</strong>
          <small>{c.cabin}</small>
        </div>
      </div>
      <div className="visit-departure">
        <div className="visit-departure-heading">
          <Icon name="pin" size={26} />
          <div>
            <h2>{c.departureHeading}</h2>
            <output aria-live="polite">{departure}</output>
          </div>
        </div>
        <div className="visit-departure-controls">
          <label>
            {c.travelTime}
            <select
              value={travel}
              onChange={(event) => setTravel(Number(event.currentTarget.value))}
            >
              {[10, 20, 30, 45].map((value) => (
                <option key={value} value={value}>
                  {value} {c.minutes}
                </option>
              ))}
            </select>
          </label>
          <label>
            {c.arrivalBuffer}
            <select
              value={buffer}
              onChange={(event) => setBuffer(Number(event.currentTarget.value))}
            >
              {[10, 20, 30].map((value) => (
                <option key={value} value={value}>
                  {value} {c.minutes}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p>{c.staleDeparture}</p>
      </div>
      <div className="visit-status-note">
        <Icon name="bell" size={24} />
        <p>{c.quietSnapshot}</p>
      </div>
      <details className="visit-recall">
        <summary>{c.missedTurn}</summary>
        <p>{c.missedTurnGuidance}</p>
      </details>
      <div className="visit-intro">
        <p>{c.checkIn}</p>
      </div>
      <div className="row">
        <ActionLink kind="secondary" href="#appointments">
          {c.appointments}
        </ActionLink>
        <ActionLink kind="quiet" href="#cancel">
          {c.cancel}
        </ActionLink>
      </div>
      <p className="visit-notes">
        {t(
          "Private updates require verified tracking access.",
          "निजी जानकारी के लिए ट्रैकिंग की अनुमति सत्यापित होनी चाहिए।",
          "खाजगी माहितीसाठी ट्रॅकिंगची परवानगी पडताळलेली असावी.",
        )}{" "}
        {c.fairness}
      </p>
    </>
  );
}

export function Visit({ page, locale, offline }: VisitProps) {
  const [query, setQuery] = useState("");
  const [beneficiary, setBeneficiary] = useState<Beneficiary>("self");
  const c = useMemo(() => visitCopy(locale), [locale]);
  const member = beneficiaryLabel(c, beneficiary);
  const step = ["book", "checkout", "confirmation"].indexOf(page);
  return (
    <div className="visit-flow">
      {(page === "find" || page === "doctors" || page === "hospitals") && (
        <Directory
          c={c}
          locale={locale}
          page={page}
          query={query}
          setQuery={setQuery}
        />
      )}
      {(page === "hospital" || page === "doctor") && (
        <Profile c={c} doctor={page === "doctor"} />
      )}
      {(page === "book" ||
        page === "checkout" ||
        page === "confirmation" ||
        page === "live" ||
        page === "cancel") && <h1>{c[page]}</h1>}
      {step >= 0 && (
        <Steps
          current={step}
          labels={[
            c.t("Review", "समीक्षा", "तपासणी"),
            c.t("₹20 checkout", "₹20 भुगतान", "₹20 पेमेंट"),
            c.t("Queue token", "कतार टोकन", "रांगेचे टोकन"),
          ]}
        />
      )}
      {page === "book" && (
        <Booking
          c={c}
          beneficiary={beneficiary}
          setBeneficiary={setBeneficiary}
          offline={offline}
        />
      )}
      {page === "checkout" && <Checkout c={c} member={member} />}
      {page === "confirmation" && <Confirmation c={c} member={member} />}
      {page === "live" && (
        <WaitingRoom c={c} locale={locale} offline={offline} />
      )}
      {page === "cancel" && <Cancellation c={c} member={member} />}
    </div>
  );
}

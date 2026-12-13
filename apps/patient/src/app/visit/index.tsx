"use client";

import { useMemo, useState } from "react";
import {
  ActionLink,
  Button,
  Queue,
  Steps,
  VisitOption,
  type Locale,
} from "@ocaise/ui";
import { Icon } from "../icons";
import { visitCopy, type VisitCopy } from "./copy";
import { Directory, Profile } from "./directory";

type VisitProps = { page: string; locale: Locale; offline: boolean };

function Summary({ c, token = false }: { c: VisitCopy; token?: boolean }) {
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
          {c.date} · {c.time} IST
        </span>
        <span>
          <Icon name="user" />
          {c.patient}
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
  locale,
  selected,
  select,
}: {
  c: VisitCopy;
  locale: Locale;
  selected: boolean;
  select: () => void;
}) {
  const { t, fee, free } = c;
  return (
    <>
      <div className="visit-intro">
        <strong>
          {c.doctor} · {c.specialty}
        </strong>
        <span>
          <Icon name="pin" />
          {c.hospital} · {c.cabin}
        </span>
        <span>
          <Icon name="user" />
          {c.patient}
        </span>
      </div>
      <fieldset className="visit-slots">
        <legend>
          {c.ui.today} · {c.date} IST
        </legend>
        <div>
          <VisitOption name="slot" locale={locale} availability="unavailable">
            {c.unavailable}
          </VisitOption>
          <VisitOption
            name="slot"
            locale={locale}
            availability="available"
            checked={selected}
            onChange={select}
          >
            {c.time}
          </VisitOption>
        </div>
      </fieldset>
      <div className="stack">
        <p>
          {t(
            `Online booking costs ${fee} and includes private queue tracking.`,
            `ऑनलाइन बुकिंग ${fee} की है। इसमें अपनी कतार की जानकारी मिलती है।`,
            `ऑनलाइन बुकिंगसाठी ${fee} लागतात. यात तुमच्या रांगेची माहिती मिळते.`,
          )}
        </p>
        <div>
          <ActionLink href="#checkout" disabled={!selected}>
            {c.checkout}
            <Icon name="arrow" />
          </ActionLink>
        </div>
      </div>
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

function Checkout({ c }: { c: VisitCopy }) {
  const { t, fee } = c;
  return (
    <>
      <Summary c={c} />
      <p className="visit-line">
        <Icon name="clock" />
        {t(
          "Checkout usually holds your time for 5 minutes. No time is held in this example.",
          "आम तौर पर समय 5 मिनट तक सुरक्षित रहता है। इस उदाहरण में कोई समय आरक्षित नहीं है।",
          "साधारणपणे वेळ ५ मिनिटे राखीव राहते. या उदाहरणात वेळ राखीव नाही.",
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
            {c.book}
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

function Confirmation({ c }: { c: VisitCopy }) {
  return (
    <>
      <p>{c.example}</p>
      <Summary c={c} token />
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

function Cancellation({ c }: { c: VisitCopy }) {
  const { t } = c;
  return (
    <>
      <Summary c={c} token />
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
            "Cancelling releases your place. To choose another time, you would need a new booking.",
            "रद्द करने पर आपकी जगह छूट जाएगी। दूसरा समय चुनने के लिए नई बुकिंग करनी होगी।",
            "रद्द केल्यास तुमची जागा सोडली जाईल. दुसरी वेळ निवडण्यासाठी नवीन बुकिंग करावे लागेल.",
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
            {c.date} · {c.time} IST · {c.cabin}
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
      <div className="visit-intro">
        <strong>
          {t("Previous estimate", "पिछला अनुमान", "आधीचा अंदाज")} · {c.estimate}
        </strong>
        <p>
          {t(
            "Times can change. This estimate is out of date.",
            "समय बदल सकता है। यह अनुमान पुराना है।",
            "वेळ बदलू शकते. हा अंदाज जुना आहे.",
          )}
        </p>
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
  const [selected, setSelected] = useState(false);
  const c = useMemo(() => visitCopy(locale), [locale]);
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
            c.ui.time,
            c.t("Checkout", "भुगतान", "पेमेंट"),
            c.t("Confirmation", "पुष्टि", "पुष्टी"),
          ]}
        />
      )}
      {page === "book" && (
        <Booking
          c={c}
          locale={locale}
          selected={selected}
          select={() => setSelected(true)}
        />
      )}
      {page === "checkout" && <Checkout c={c} />}
      {page === "confirmation" && <Confirmation c={c} />}
      {page === "live" && (
        <WaitingRoom c={c} locale={locale} offline={offline} />
      )}
      {page === "cancel" && <Cancellation c={c} />}
    </div>
  );
}

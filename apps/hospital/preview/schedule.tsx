import { Clinic } from "./clinic";
import { minutes, effective } from "./configuration";
import { useContext, useRef, useState } from "react";
import { clock, useReasons } from "./operations";
import { useLabels } from "./visits";
import {
  cutoff,
  hospitalClose,
  sessionClose,
  type Pause,
  type doctorShift,
} from "./shift";

type Shift = ReturnType<typeof doctorShift>;
export function useShiftLabels() {
  const { t } = useLabels();
  const reasons: Record<string, string> = {
    ...useReasons(),
    unverified: t(
      "Professional verification required",
      "पेशेवर सत्यापन आवश्यक",
      "व्यावसायिक पडताळणी आवश्यक",
    ),
    restricted: t("Operational restriction", "संचालन प्रतिबंध", "कामकाजावर निर्बंध"),
    stale: t(
      "Availability unavailable · read only",
      "उपलब्धता अज्ञात · केवल देखें",
      "उपलब्धता अज्ञात · फक्त पाहा",
    ),
    timed: t("Timed break", "समयबद्ध विराम", "ठरावीक विश्रांती"),
  };
  return reasons;
}

export function BreakControl({
  pause,
  change,
  disabled,
  current,
  remaining,
}: {
  pause?: Pause;
  change: (p?: Pause) => void;
  disabled: boolean;
  current: boolean;
  remaining: number;
}) {
  const { t } = useLabels();
  const dialog = useRef<HTMLDialogElement>(null);
  const [choice, choose] = useState("");
  const [later, schedule] = useState(true);
  const queued = pause && pause.start === undefined;
  if (pause)
    return (
      <div className="row">
        <strong className="paused">
          {queued
            ? t("After consultation", "परामर्श के बाद", "तपासणीनंतर")
            : remaining
              ? remaining + " " + t("min remaining", "मिनट बाकी", "मिनिटे बाकी")
              : t("Indefinite break", "अनिश्चित विराम", "अनिश्चित विश्रांती")}
        </strong>
        <button disabled={disabled} onClick={() => change()}>
          {queued
            ? t("Cancel break", "विराम रद्द करें", "विश्रांती रद्द करा")
            : t("End break", "विराम समाप्त करें", "विश्रांती संपवा")}
        </button>
      </div>
    );
  return (
    <>
      <button
        disabled={disabled}
        onClick={() => {
          choose("");
          schedule(true);
          dialog.current?.showModal();
        }}
      >
        {t("Start break", "विराम शुरू करें", "विश्रांती सुरू करा")}
      </button>
      <dialog className="upi" ref={dialog} aria-labelledby="break-heading">
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            const duration =
              choice === "custom"
                ? Number(new FormData(e.currentTarget).get("minutes"))
                : Number(choice);
            if (disabled) return;
            dialog.current?.close();
            change({
              start: current && later ? undefined : 0,
              duration: duration || undefined,
            });
          }}
        >
          <h2 id="break-heading">
            {t("Start break", "विराम शुरू करें", "विश्रांती सुरू करा")}
          </h2>
          <label>
            {t("Break duration", "विराम अवधि", "विश्रांती कालावधी")}
            <select value={choice} onChange={(e) => choose(e.target.value)}>
              <option value="">
                {t("Until I end it", "स्वयं समाप्त करने तक", "स्वतः संपवेपर्यंत")}
              </option>
              {[10, 15, 30, 60].map((x) => (
                <option key={x} value={x}>
                  {x} {t("min", "मिनट", "मिनिटे")}
                </option>
              ))}
              <option value="custom">{t("Custom", "अन्य", "इतर")}</option>
            </select>
          </label>
          {choice === "custom" && (
            <label>
              {t("Minutes", "मिनट", "मिनिटे")}
              <input name="minutes" type="number" min="1" required />
            </label>
          )}
          {current && (
            <label className="check">
              <input
                type="checkbox"
                checked={later}
                onChange={(e) => schedule(e.target.checked)}
              />
              {t(
                "Begin after this consultation",
                "इस परामर्श के बाद शुरू करें",
                "या तपासणीनंतर सुरू करा",
              )}
            </label>
          )}
          <p>
            {t(
              "Admissions pause during the break. The current patient keeps the cabin until you finish.",
              "विराम में प्रवेश रुकेंगे। समाप्ति तक वर्तमान रोगी कक्ष में रहेगा।",
              "विश्रांतीत प्रवेश थांबतील. तपासणी संपेपर्यंत सध्याचा रुग्ण कक्षात राहील.",
            )}
          </p>
          <div className="row">
            <button type="button" onClick={() => dialog.current?.close()}>
              {t("Cancel", "रद्द करें", "रद्द करा")}
            </button>
            <button className="primary" disabled={disabled}>
              {t("Confirm break", "विराम की पुष्टि", "विश्रांती निश्चित करा")}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
export type Leave = {
  date: string;
  period: boolean;
  submitted?: boolean;
  state: "pending" | "withdrawn" | "approved" | "cancelled" | "rejected";
};
export const examples: Leave[] = [
  { date: "2026-12-16", period: false, state: "approved" },
  { date: "2026-12-17", period: true, state: "rejected" },
  { date: "2026-12-18", period: false, state: "cancelled" },
];
export function Schedule({
  shift,
  requests,
  update,
  disabled,
}: {
  shift: Shift;
  requests: Leave[];
  update: (list: Leave[]) => void;
  disabled: boolean;
}) {
  const { t } = useLabels();
  const [date, pick] = useState("2026-12-14");
  const [period, select] = useState(false);
  const blocked = requests.some(
    (x) => x.date === date && ["approved", "pending"].includes(x.state),
  );
  const labels = {
    approved: t("Approved", "स्वीकृत", "मंजूर"),
    pending: t("Pending review", "समीक्षा लंबित", "पुनरावलोकन बाकी"),
    withdrawn: t("Withdrawn", "वापस लिया", "मागे घेतली"),
    cancelled: t("Cancelled", "रद्द", "रद्द"),
    rejected: t("Rejected", "अस्वीकृत", "नामंजूर"),
  };
  const day = useContext(Clinic);
  const schedule = day.members.find(
    (m) => day.facility.doctors[m.assignment ?? -1]?.id === shift.id,
  )!.schedule;
  const config = effective(day.settings, schedule, day.now);
  const hours = day
    ? clock(minutes(schedule.open)) +
      " – " +
      clock(minutes(schedule.close)) +
      (schedule.second
        ? " / " +
          clock(minutes(schedule.second)) +
          " – " +
          clock(minutes(schedule.end))
        : "")
    : "9 AM – " + clock(sessionClose);
  const whole = t("Whole day", "पूरा दिन", "पूर्ण दिवस");
  const session =
    t("Scheduled period", "निर्धारित अवधि", "नियोजित सत्र") +
    " · " +
    clock(minutes(schedule.open)) +
    " – " +
    clock(minutes(schedule.close));
  const paused = t("Bookings paused", "बुकिंग रुकी", "नोंदणी थांबली");
  return (
    <div className="doctor-columns">
      <section className="panel stack">
        <h2>{t("Approved hours", "स्वीकृत समय", "मंजूर वेळ")}</h2>
        <strong>
          {day ? t("Sessions", "सत्र", "सत्रे") : t("Daily", "प्रतिदिन", "दररोज")} ·{" "}
          {hours}
        </strong>
        <p>
          {t("Hospital hours", "अस्पताल समय", "रुग्णालय वेळ")} ·{" "}
          {day ? clock(minutes(day.settings.open)) : "8 AM"} –{" "}
          {clock(config?.hospitalClose ?? hospitalClose)}
        </p>
        <p>
          {t("Booking cutoff", "बुकिंग सीमा", "नोंदणी मर्यादा")} ·{" "}
          {clock(config?.cutoff ?? cutoff)}
        </p>
        <p>
          {t("Daily limit", "दैनिक सीमा", "दैनिक मर्यादा")} · {shift.limit} ·{" "}
          {t("Walk-in reserve", "वॉक-इन आरक्षण", "प्रत्यक्ष नोंदणी राखीव")}{" "}
          {day?.settings.reserve ?? 30}%
        </p>
        <p>
          {t("Duration fallback", "मानक अवधि", "मानक कालावधी")} ·{" "}
          {config?.duration ?? 5} {t("min", "मिनट", "मिनिटे")}
        </p>
        <small>
          {t(
            "Hospital Administrator manages these settings.",
            "इनका प्रबंधन अस्पताल प्रशासक करते हैं।",
            "हे पर्याय रुग्णालय प्रशासक व्यवस्थापित करतात.",
          )}
        </small>
      </section>
      <section className="panel stack leave">
        <h2>{t("Future leave", "आगामी छुट्टी", "पुढील रजा")}</h2>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (!disabled && !blocked && date >= "2026-12-14")
              update([
                { date, period, submitted: true, state: "pending" },
                ...requests,
              ]);
          }}
        >
          <label>
            {t("Leave date", "छुट्टी की तारीख", "रजेची तारीख")}
            <input
              type="date"
              min="2026-12-14"
              required
              value={date}
              onChange={(e) => pick(e.target.value)}
            />
          </label>
          <label>
            {t("Coverage", "अवधि", "कालावधी")}
            <select
              value={Number(period)}
              onChange={(e) => select(e.target.value === "1")}
            >
              <option value="0">{whole}</option>
              <option value="1">{session}</option>
            </select>
          </label>
          <button disabled={disabled || blocked} className="primary">
            {t("Request leave", "छुट्टी माँगें", "रजा मागा")}
          </button>
        </form>
        <small>
          {t(
            "Independent review required. Reception coordinates affected visits. No automatic transfers or cancellations.",
            "स्वतंत्र स्वीकृति आवश्यक। रिसेप्शन प्रभावित मुलाकातें संभालेगा। स्वतः बदलाव या रद्द नहीं।",
            "स्वतंत्र मंजुरी आवश्यक. स्वागत कक्ष बाधित भेटी हाताळेल. आपोआप बदल किंवा रद्द होणार नाही.",
          )}
        </small>
        {requests.map((x, i) => (
          <div className="doctor-line" key={i}>
            <div>
              {x.date} · {x.period ? session : whole}
              <strong>
                {labels[x.state]}{" "}
                {["approved", "pending"].includes(x.state) && " · " + paused}
              </strong>
            </div>
            {x.state === "pending" && (
              <button
                disabled={disabled}
                onClick={() =>
                  update(
                    requests.map((y) =>
                      y === x ? { ...y, state: "withdrawn" } : y,
                    ),
                  )
                }
              >
                {t("Withdraw request", "अनुरोध वापस लें", "विनंती मागे घ्या")}
              </button>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}

import { useRef, useState } from "react";
import {
  actionReason,
  clock,
  callDeadline,
  holdDeadline,
  queueProjection,
  type Action,
} from "./operations";
import { useLabels, type Visit } from "./visits";
import type { doctorShift } from "./shift";
export type QueueProps = {
  visits: Visit[];
  shift: ReturnType<typeof doctorShift>;
  now: number;
  disabled: boolean;
  act: (v: Visit, action: Action) => void;
};

export function Cabin(props: QueueProps) {
  const { visits, shift, now, disabled, act } = props;
  const { current, next } = queueProjection(visits, shift.name);
  const { t, cabin } = useLabels();
  return (
    <section className="consult">
      <div>
        <span>
          {shift.name} · {cabin} {shift.cabin} ·{" "}
          {t("Current", "वर्तमान", "सध्याचा")}
        </span>
        <b>{current?.token ?? "—"}</b>
        {current ? (
          <>
            <strong>
              {current.person.name} · {current.person.id}
            </strong>
            <span>
              {clock(current.started ?? now)} · {shift.minutes}{" "}
              {t("min elapsed", "मिनट बीते", "मिनिटे झाली")}
            </span>
            <button disabled={disabled} onClick={() => act(current, "finish")}>
              {t("Finish Consultation", "परामर्श समाप्त करें", "तपासणी संपवा")}
            </button>
          </>
        ) : (
          <span>{t("Cabin empty", "कक्ष खाली", "कक्ष रिकामा")}</span>
        )}
      </div>
      <div>
        <span>
          {shift.blocked
            ? t("Next in order · paused", "अगला क्रम · रुका", "पुढील क्रम · थांबला")
            : t("Next eligible", "अगला पात्र", "पुढील पात्र")}
        </span>
        <b>{next?.token ?? "—"}</b>
        {next ? (
          <>
            <strong>
              {next.person.name} · {next.person.id}
            </strong>
            <span>
              {t(
                "Verify identity at cabin entry",
                "प्रवेश पर पहचान जाँचें",
                "प्रवेशावेळी ओळख तपासा",
              )}
            </span>
            {next.state === "called" && (
              <strong>
                {t(
                  "Called · grace until",
                  "बुलावा · प्रतीक्षा तक",
                  "पुकारा · प्रतीक्षा पर्यंत",
                )}{" "}
                {clock(callDeadline(next))}
              </strong>
            )}
            <div className="row">
              <button
                className="primary"
                disabled={
                  disabled ||
                  actionReason(visits, next.id, "enter", now, shift.blocked) !==
                    "allowed"
                }
                onClick={(e) => {
                  if (e.detail <= 1) act(next, "enter");
                }}
              >
                {t("Mark next in", "अगले का प्रवेश", "पुढील प्रवेश")} · {next.token}
              </button>
              {actionReason(visits, next.id, "hold", now, shift.blocked) ===
                "allowed" && <DoctorQueue {...props} shortcut={next} />}
              {next.state === "waiting" && (
                <button
                  disabled={
                    disabled ||
                    actionReason(
                      visits,
                      next.id,
                      "call",
                      now,
                      shift.blocked,
                    ) !== "allowed"
                  }
                  onClick={() => act(next, "call")}
                >
                  {t("Call patient", "रोगी बुलाएँ", "रुग्णाला बोलवा")}
                </button>
              )}
            </div>
          </>
        ) : (
          <span>
            {t(
              "No eligible patient · check missed and held visits",
              "कोई पात्र रोगी नहीं · छूटी और होल्ड वाली मुलाकातें देखें",
              "पात्र रुग्ण नाही · चुकलेल्या व होल्डवरील भेटी पाहा",
            )}
          </span>
        )}
      </div>
    </section>
  );
}

export function DoctorQueue({
  visits,
  shift,
  now,
  disabled,
  act,
  shortcut,
}: QueueProps & { shortcut?: Visit }) {
  const { t, states, token } = useLabels();
  const { ready, called, held, missed } = queueProjection(visits, shift.name);
  const [pending, set] = useState<{
    visit: Visit;
    action: "hold" | "return" | "recall";
  }>();
  const dialog = useRef<HTMLDialogElement>(null);
  const hold = t("Hold", "होल्ड करें", "होल्ड करा");
  const recall = t("Verify & recall", "जाँचें और पुनर्बुलाएँ", "तपासा व पुन्हा पुकारा");
  const unhold = t("Unhold", "होल्ड हटाएँ", "होल्ड काढा");
  const min = t("min", "मिनट", "मिनिटे");
  const labels = { hold, recall, return: unhold };
  function open(visit: Visit, action: "hold" | "return" | "recall") {
    set({ visit, action });
    requestAnimationFrame(() => dialog.current?.showModal());
  }
  function confirm(action: Action) {
    if (pending && !disabled) act(pending.visit, action);
    dialog.current?.close();
  }
  const groups: [string, Visit[]][] = [
    [states.waiting, ready],
    ...(called.length ? [[states.called, called] as [string, Visit[]]] : []),
    [
      states.held,
      [
        ...held,
        ...visits.filter(
          (v) => v.state === "cancelled" && v.hold !== undefined,
        ),
      ],
    ],
    [states.missed, missed],
  ];
  return (
    <>
      {shortcut ? (
        <button disabled={disabled} onClick={() => open(shortcut, "hold")}>
          {hold}
        </button>
      ) : (
        groups.map(([name, rows]) => (
          <section className="panel stack" key={name}>
            <h2>
              {name} · {rows.filter((v) => v.state !== "cancelled").length}
            </h2>
            {rows.map((v) => {
              const deadline = holdDeadline(v);
              const allowed = (action: Action) =>
                actionReason(visits, v.id, action, now, shift.blocked) ===
                "allowed";
              return (
                <div className="doctor-line" key={v.id} data-token={v.token}>
                  <div>
                    <strong>
                      {token} {v.token} · {v.person.name}
                    </strong>
                    {v.state === "called"
                      ? states.called +
                        " · " +
                        (callDeadline(v) - now) +
                        " " +
                        min
                      : v.state === "waiting" && v.returned !== undefined
                        ? t(
                            "Verified return · priority",
                            "सत्यापित वापसी · प्राथमिकता",
                            "परत आल्याची खात्री · प्राधान्य",
                          )
                        : states[v.state]}
                    {deadline !== undefined &&
                      v.state === "waiting" &&
                      now >= deadline && (
                        <small>
                          {t(
                            "New hold requires authorized review. Contact administration.",
                            "नए होल्ड के लिए प्रशासन से समीक्षा कराएँ।",
                            "नवीन होल्डसाठी प्रशासनाकडून पुनरावलोकन घ्या.",
                          )}
                        </small>
                      )}
                    {deadline !== undefined &&
                      (v.state === "held" || v.state === "cancelled") && (
                        <small>
                          {t("Hold deadline", "होल्ड सीमा", "होल्ड मुदत")} ·{" "}
                          {clock(deadline)} ·{" "}
                          {now < deadline
                            ? deadline - now + " " + min
                            : v.state === "cancelled"
                              ? t("No-show", "अनुपस्थित", "गैरहजर")
                              : t(
                                  "Expired · review required",
                                  "समाप्त · समीक्षा आवश्यक",
                                  "मुदत संपली · पुनरावलोकन आवश्यक",
                                )}
                        </small>
                      )}
                  </div>
                  <div className="row">
                    {allowed("hold") && (
                      <button
                        disabled={disabled}
                        onClick={() => open(v, "hold")}
                      >
                        {hold}
                      </button>
                    )}
                    {allowed("return") && (
                      <button
                        disabled={disabled}
                        onClick={() => open(v, "return")}
                      >
                        {unhold} · {v.token}
                      </button>
                    )}
                    {allowed("recall") && (
                      <button
                        disabled={disabled}
                        onClick={() => open(v, "recall")}
                      >
                        {recall} · {v.token}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        ))
      )}
      <dialog
        className="upi"
        ref={dialog}
        aria-labelledby={shortcut ? "shortcut-title" : "verify-title"}
        onClose={() => set(undefined)}
      >
        {pending && (
          <div className="stack">
            <h2 id={shortcut ? "shortcut-title" : "verify-title"}>
              {labels[pending.action]} · {pending.visit.token} ·{" "}
              {pending.visit.person.name}
            </h2>
            {pending.action === "hold" ? (
              <>
                <p>
                  {t(
                    "Verify the reason. Travel alone does not justify a hold.",
                    "कारण जाँचें। केवल यात्रा के कारण होल्ड न करें।",
                    "कारण तपासा. केवळ प्रवासामुळे होल्ड करू नका.",
                  )}{" "}
                  · {clock(holdDeadline(pending.visit) ?? now + 30)}
                </p>
                <button disabled={disabled} onClick={() => confirm("hold")}>
                  {t("Verified absence", "अनुपस्थिति की पुष्टि", "गैरहजेरीची खात्री")}
                </button>
                <button disabled={disabled} onClick={() => confirm("defer")}>
                  {t(
                    "Patient requested deferral",
                    "रोगी ने प्रतीक्षा मांगी",
                    "रुग्णाने थांबण्याची विनंती केली",
                  )}
                </button>
              </>
            ) : (
              <button
                className="primary"
                disabled={disabled}
                onClick={() => confirm(pending.action)}
              >
                {t(
                  "Confirm present and ready",
                  "उपस्थिति और तैयारी की पुष्टि",
                  "हजर आणि तयार असल्याची पुष्टी",
                )}
              </button>
            )}
            <button onClick={() => dialog.current?.close()}>
              {t("Cancel", "रद्द करें", "रद्द करा")}
            </button>
          </div>
        )}
      </dialog>
    </>
  );
}

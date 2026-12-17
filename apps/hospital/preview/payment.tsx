import { clock } from "./operations";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@ocaise/ui/src/icons";
import { useLabels } from "./visits";

export function Payment({
  intent,
  pending,
  collector,
  summary,
  upgrade,
  commit,
  offline,
  visible,
  unavailable,
  expiry,
  lock,
}: {
  intent: string;
  pending?: string;
  collector: boolean;
  summary: string;
  upgrade: boolean;
  commit: (method: "cash" | "upi", lost: boolean) => void;
  offline: boolean;
  visible: boolean;
  unavailable: boolean;
  expiry: number;
  lock: (value: boolean, response: string) => void;
}) {
  const { t } = useLabels();
  const responses = {
    generating: t("Generating QR", "QR बन रहा है", "QR तयार होत आहे"),
    waiting: t("Awaiting payment", "भुगतान की प्रतीक्षा", "भरण्याची प्रतीक्षा"),
    verifying: t("Verifying payment", "भुगतान सत्यापन", "भरणा तपासत आहोत"),
    verified: t("Verified payment", "सत्यापित भुगतान", "भरणा पडताळला"),
    failed: t("Payment failed", "भुगतान विफल", "भरणा अयशस्वी"),
    expired: t("QR expired", "QR समाप्त", "QR कालबाह्य"),
    interrupted: t("Connection interrupted", "संपर्क टूटा", "संपर्क तुटला"),
    unknown: t("Unknown payment status", "स्थिति अज्ञात", "स्थिती अज्ञात"),
    pending: t(
      "Received · fulfilment pending",
      "प्राप्त · पुष्टि बाकी",
      "प्राप्त · पूर्तता बाकी",
    ),
    late: t(
      "Late payment · reconciliation required",
      "देर से भुगतान · मिलान आवश्यक",
      "उशिरा भरणा · ताळमेळ आवश्यक",
    ),
    clear: t(
      "Reconciled · no debit",
      "मिलान पूर्ण · राशि नहीं कटी",
      "ताळमेळ पूर्ण · रक्कम वजा नाही",
    ),
  };
  type State = keyof typeof responses;
  const [state, setState] = useState<State | null>(() =>
      pending && Object.hasOwn(responses, pending) ? (pending as State) : null,
    ),
    [cash, setCash] = useState(false),
    [received, setReceived] = useState(false),
    [lost, setLost] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const busy = state !== null && state !== "clear";
  useEffect(() => {
    if (!visible) dialog.current?.close();
  }, [visible]);
  useEffect(() => {
    if (offline) {
      setReceived(false);
      if (state === "waiting" || state === "generating")
        setState("interrupted");
    }
  }, [offline, state]);
  function open() {
    if (offline || dialog.current?.open) return;
    setCash(false);
    setReceived(false);
    setLost(false);
    if (!busy) {
      setState("waiting");
      lock(true, "waiting");
    }
    dialog.current?.showModal();
  }
  const warning = t(
    "Closing or expiry does not rule out payment. Reconcile before retrying or taking cash.",
    "बंद या समाप्त होने पर भी भुगतान संभव है। पुनः प्रयास या नकद से पहले मिलान करें।",
    "बंद किंवा कालबाह्य झाले तरी भरणा शक्य आहे. पुन्हा प्रयत्न किंवा रोख घेण्यापूर्वी ताळमेळ करा.",
  );
  return (
    <div className="stack payment">
      <div className="methods">
        {/* Keep the interrupted trigger focusable for native dialog restoration.
            open() also rejects activation while offline. */}
        <button
          className="primary"
          disabled={offline && !busy}
          aria-disabled={offline}
          onClick={open}
        >
          <Icon name="card" />
          {busy
            ? t("Resume online", "ऑनलाइन स्थिति", "ऑनलाइन स्थिती")
            : t("Pay Online", "ऑनलाइन भुगतान", "ऑनलाइन भरा")}
        </button>
        <button
          aria-pressed={cash}
          className="secondary"
          disabled={offline || !collector || busy}
          onClick={() => setCash(true)}
        >
          <Icon name="receipt" />
          {t("Collect Cash", "नकद लें", "रोख घ्या")}
        </button>
      </div>
      {!collector && (
        <small>
          {t(
            "Cash not authorized at this desk.",
            "यहाँ नकद की अनुमति नहीं।",
            "येथे रोख परवानगी नाही.",
          )}
        </small>
      )}
      {state && (
        <p role="status" className={busy ? "exception" : "match"}>
          {responses[state]}
        </p>
      )}
      {busy && <small>{warning}</small>}
      {cash && collector && !busy && (
        <>
          <strong>{t("Collect ₹20.00", "₹20.00 लें", "₹20.00 घ्या")}</strong>
          <span>{summary}</span>
          <label className="check">
            <input
              type="checkbox"
              checked={received}
              onChange={(e) => setReceived(e.target.checked)}
            />
            {t(
              "I physically received ₹20 in this sample",
              "इस नमूने में मुझे ₹20 नकद मिले",
              "या नमुन्यात मला ₹20 रोख मिळाले",
            )}
          </label>
          <button
            className="primary"
            disabled={!received || offline}
            onClick={() => {
              if (received && collector && !busy) commit("cash", lost);
            }}
          >
            {upgrade
              ? t(
                  "Confirm cash & upgrade",
                  "नकद पुष्टि और अपग्रेड",
                  "रोख पुष्टी व सुधारणा",
                )
              : t(
                  "Confirm Cash & Issue Token",
                  "नकद पुष्टि और टोकन जारी करें",
                  "रोख पुष्टी करून टोकन द्या",
                )}
          </button>
          <label className="check">
            <input
              type="checkbox"
              checked={lost}
              onChange={(e) => setLost(e.target.checked)}
            />
            {t(
              "Simulate lost response",
              "उत्तर खोने का नमूना",
              "उत्तर हरवण्याचा नमुना",
            )}
          </label>
        </>
      )}
      <dialog ref={dialog} aria-labelledby="qr-title" className="upi">
        <div className="stack">
          <div className="bar">
            <h2 id="qr-title">Razorpay · UPI</h2>
            <button onClick={() => dialog.current?.close()}>
              {t("Close", "बंद करें", "बंद करा")}
            </button>
          </div>
          <strong>{summary}</strong>
          <div className="qr-demo">
            <Icon name="card" size={36} />
            <b>₹20.00</b>
            {t(
              "Sample QR · cannot scan",
              "नमूना QR · स्कैन नहीं होगा",
              "नमुना QR · स्कॅन होत नाही",
            )}
            <small>{intent}</small>
          </div>
          <p>
            {t(
              "In service, scan with a UPI app on the patient’s phone. Never share a PIN or OTP.",
              "वास्तविक सेवा में रोगी के फोन पर UPI ऐप से स्कैन करें। PIN या OTP न दें।",
              "प्रत्यक्ष सेवेत रुग्णाच्या फोनवर UPI ॲपने स्कॅन करा. PIN किंवा OTP देऊ नका.",
            )}
          </p>
          <small>
            {t("Sample expiry", "नमूना समाप्ति", "नमुना मुदत")} · {clock(expiry)}{" "}
            IST
          </small>
          <strong role="status">
            {offline ? responses.interrupted : state && responses[state]}
          </strong>
          <label>
            {t(
              "Simulated server response",
              "नमूना सर्वर उत्तर",
              "नमुना सर्व्हर उत्तर",
            )}
            <select
              disabled={offline || state === "late"}
              value={state ?? "waiting"}
              onChange={(e) => {
                const next = e.target.value as State;
                setState(next);
                lock(next !== "clear", next);
              }}
            >
              {Object.entries(responses).map(([key, value]) => (
                <option
                  key={key}
                  value={key}
                  disabled={
                    state === "late"
                      ? key !== "late"
                      : (state === "pending" || state === "verified") &&
                        !["verified", "pending", "late"].includes(key)
                  }
                >
                  {value}
                </option>
              ))}
            </select>
          </label>
          {unavailable && (
            <p role="alert">
              {t(
                "Eligibility changed · reconcile before fulfilment",
                "पात्रता बदली · पहले मिलान करें",
                "पात्रता बदलली · आधी पडताळा",
              )}
            </p>
          )}
          {state === "late" ? (
            <p role="alert">
              {t(
                "Hold for independent review. Reload to reset this sample only.",
                "स्वतंत्र समीक्षा की प्रतीक्षा करें। नमूना रीसेट करने के लिए पुनः लोड करें।",
                "स्वतंत्र पुनरावलोकनाची वाट पाहा. नमुना पुन्हा लोड करा.",
              )}
            </p>
          ) : state === "verified" ? (
            <button
              className="primary"
              disabled={offline || unavailable}
              onClick={() => {
                dialog.current?.close();
                commit("upi", false);
              }}
            >
              {t("View sample fulfilment", "नमूना पुष्टि देखें", "नमुना पूर्तता पहा")}
            </button>
          ) : state === "clear" ? (
            <button onClick={() => dialog.current?.close()}>
              {t(
                "Return to payment choices",
                "भुगतान विकल्प देखें",
                "भरणा पर्याय पाहा",
              )}
            </button>
          ) : (
            <small>{warning}</small>
          )}
        </div>
      </dialog>
    </div>
  );
}

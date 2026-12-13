import { copy, formats, type Locale } from "@ocaise/ui";
import { common, localize } from "../copy";

// Frozen, public examples. No patient, session or clock data is read here.
export function visitCopy(locale: Locale) {
  const t = localize(locale);
  const ui = copy(locale);
  const { find, ticket, wait, cabin, appointments } = common(locale);
  const format = formats(locale, "Asia/Kolkata");
  const sample = (time: string) => new Date(`2026-12-13T${time}:00+05:30`);
  const when = (time: string) => format.time.format(sample(time)).toUpperCase();
  const money = new Intl.NumberFormat(`${locale}-IN`, {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  });
  const fee = money.format(20);
  const free = money.format(0);
  return {
    t,
    ui,
    fee,
    free,
    format,
    when,
    date: format.date.format(sample("10:30")),
    time: when("10:30"),
    unavailable: when("10:00"),
    lastUpdate: when("10:10"),
    estimate: `${when("10:30")} – ${when("10:45")}`,
    hospital: t("Hospital A", "अस्पताल A", "रुग्णालय A"),
    district: t("Sample district", "नमूना ज़िला", "नमुना जिल्हा"),
    doctor: t("Dr A", "डॉ. A", "डॉ. A"),
    specialty: t("General medicine", "सामान्य चिकित्सा", "सामान्य वैद्यक"),
    cabin,
    appointments,
    find,
    doctors: t("Doctors", "डॉक्टर", "डॉक्टर"),
    hospitals: t("Hospitals", "अस्पताल", "रुग्णालये"),
    book: t("Choose a time", "समय चुनें", "वेळ निवडा"),
    checkout: t("Review checkout", "भुगतान का विवरण देखें", "पेमेंटचे तपशील पाहा"),
    confirmation: t("Sample confirmation", "पुष्टि का नमूना", "पुष्टीचा नमुना"),
    live: wait,
    cancel: t(
      "Review cancellation",
      "रद्द करने की जानकारी देखें",
      "रद्द करण्याचे तपशील पाहा",
    ),
    patient: t("For myself", "अपने लिए", "माझ्यासाठी"),
    token: ticket,
    checkIn: t(
      "Check in at reception or an authorised QR station when you arrive.",
      "पहुँचने पर रिसेप्शन या अधिकृत QR स्टेशन पर अपनी उपस्थिति दर्ज करें।",
      "पोहोचल्यावर स्वागत कक्षात किंवा अधिकृत QR केंद्रावर हजेरी नोंदवा.",
    ),
    noRefund: t(
      `The ${fee} service fee is non-refundable if you cancel or miss your visit.`,
      `आपके रद्द करने या न आने पर ${fee} सेवा शुल्क वापस नहीं मिलेगा।`,
      `तुम्ही भेट रद्द केल्यास किंवा गैरहजर राहिल्यास ${fee} सेवा शुल्क परत मिळणार नाही.`,
    ),
    fairness: t(
      "Everyone joins the same queue. Paying never changes your place or care.",
      "सभी एक ही कतार में हैं। भुगतान से आपकी बारी या इलाज नहीं बदलता।",
      "सर्वांसाठी एकच रांग आहे. पैसे भरल्याने तुमचा क्रम किंवा उपचार बदलत नाहीत.",
    ),
    example: t(
      "This example has no booking, charge or valid token.",
      "इस उदाहरण में कोई बुकिंग, भुगतान या मान्य टोकन नहीं है।",
      "या उदाहरणात बुकिंग, पेमेंट किंवा वैध टोकन नाही.",
    ),
  };
}

export type VisitCopy = ReturnType<typeof visitCopy>;

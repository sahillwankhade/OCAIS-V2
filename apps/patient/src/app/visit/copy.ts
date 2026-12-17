import { copy, formats, type Locale } from "@ocaise/ui";
import { common, localize } from "../copy";

// Frozen, public examples. No patient, session or clock data is read here.
export function visitCopy(locale: Locale) {
  const t = localize(locale);
  const ui = copy(locale);
  const { find, ticket, wait, cabin, appointments } = common(locale);
  const format = formats(locale, "Asia/Kolkata");
  const sample = (time: string) => new Date(`2026-12-13T${time}:00+05:30`);
  const estimateStart = sample("10:30");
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
    lastUpdate: when("10:10"),
    estimate: `${when("10:30")} – ${when("10:45")}`,
    estimateStart,
    estimateWait: t("20–35 min", "20–35 मिनट", "20–35 मिनिटे"),
    hospital: t("Hospital A", "अस्पताल A", "रुग्णालय A"),
    district: t("Sample district", "नमूना ज़िला", "नमुना जिल्हा"),
    doctor: t("Dr A", "डॉ. A", "डॉ. A"),
    specialty: t("General medicine", "सामान्य चिकित्सा", "सामान्य वैद्यक"),
    cabin,
    appointments,
    find,
    doctors: t("Doctors", "डॉक्टर", "डॉक्टर"),
    hospitals: t("Hospitals", "अस्पताल", "रुग्णालये"),
    book: t("Review today’s booking", "आज की बुकिंग देखें", "आजची नोंदणी तपासा"),
    checkout: t("Review ₹20 checkout", "₹20 भुगतान देखें", "₹20 पेमेंट तपासा"),
    confirmation: t("Sample confirmation", "पुष्टि का नमूना", "पुष्टीचा नमुना"),
    live: wait,
    track: t("Track queue", "कतार देखें", "रांग पाहा"),
    cancel: t(
      "Review cancellation",
      "रद्द करने की जानकारी देखें",
      "रद्द करण्याचे तपशील पाहा",
    ),
    patient: t("For myself", "अपने लिए", "माझ्यासाठी"),
    token: ticket,
    checkIn: t(
      "A confirmed booking joins the queue immediately. You can record arrival at reception or an authorised QR station when you get there.",
      "पुष्ट बुकिंग तुरंत कतार में जुड़ती है। पहुँचने पर आप रिसेप्शन या अधिकृत QR स्टेशन पर आगमन दर्ज कर सकते हैं।",
      "निश्चित नोंदणी लगेच रांगेत येते. पोहोचल्यावर स्वागत कक्षात किंवा अधिकृत QR केंद्रावर हजेरी नोंदवू शकता.",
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
    peopleAhead: t("People ahead", "आपसे पहले", "तुमच्यापुढे"),
    previousWait: t(
      "Previous wait range",
      "पिछला अनुमानित समय",
      "आधीचा अंदाजित वेळ",
    ),
    consultationStatus: t(
      "Consultation status",
      "परामर्श की स्थिति",
      "तपासणीची स्थिती",
    ),
    waiting: t("Waiting", "प्रतीक्षा में", "प्रतीक्षेत"),
    updatesPaused: t("Updates paused", "अपडेट रुके हैं", "अपडेट थांबले आहेत"),
    arrivalStatus: t("Arrival status", "पहुँच की स्थिति", "हजेरीची स्थिती"),
    arrivalUnrecorded: t(
      "Arrival not recorded",
      "आगमन दर्ज नहीं हुआ",
      "आगमन नोंदलेले नाही",
    ),
    atLastUpdate: t("At last update", "पिछले अपडेट पर", "शेवटच्या अपडेटवर"),
    departureHeading: t(
      "Leave-home guidance",
      "घर से निकलने का समय",
      "घरातून निघण्याची वेळ",
    ),
    travelTime: t("Travel time", "यात्रा समय", "प्रवासाचा वेळ"),
    arrivalBuffer: t(
      "Arrival buffer",
      "पहुँचने का अतिरिक्त समय",
      "पोहोचण्याचा अतिरिक्त वेळ",
    ),
    minutes: t("min", "मिनट", "मिनिटे"),
    staleDeparture: t(
      "Calculated from the previous estimate. Updates are paused, so check the display before leaving.",
      "यह पिछले अनुमान से निकाला गया है। अपडेट रुके हैं, इसलिए निकलने से पहले स्क्रीन देखें।",
      "ही वेळ आधीच्या अंदाजावरून काढली आहे. अपडेट थांबले आहेत, त्यामुळे निघण्यापूर्वी फलक पाहा.",
    ),
    quietSnapshot: t(
      "No delay, recall or notification is reported in this snapshot.",
      "इस नमूने में देरी, दोबारा बुलावा या सूचना नहीं दिख रही।",
      "या नमुन्यात उशीर, पुन्हा पुकारा किंवा सूचना दिसत नाही.",
    ),
    missedTurn: t("If you miss your turn", "बारी छूट जाए तो", "क्रम चुकल्यास"),
    missedTurnGuidance: t(
      "Return to the waiting area and follow the display or staff instructions. Do not assume a recall or keep a past estimate as a live turn.",
      "प्रतीक्षा क्षेत्र में लौटें और स्क्रीन या कर्मचारियों के निर्देश मानें। दोबारा बुलावे या पुराने अनुमान को वर्तमान बारी न मानें।",
      "प्रतीक्षा क्षेत्रात परत जा आणि फलक किंवा कर्मचाऱ्यांच्या सूचना पाळा. पुन्हा पुकारा किंवा जुना अंदाज सध्याचा क्रम मानू नका.",
    ),
  };
}

export type VisitCopy = ReturnType<typeof visitCopy>;

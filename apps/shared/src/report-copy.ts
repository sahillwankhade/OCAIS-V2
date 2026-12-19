export type ReportLanguage = "en" | "hi" | "mr";
export type ReportData = {
  definition: string;
  scope: { role: string; kind: string; hospital?: string; doctor?: string; department?: string };
  zone: string;
  start: string;
  endExclusive: string;
  asOf: string;
  data: Record<string, unknown>;
};

const labels: Record<string, [string, string, string]> = {
  operations: ["Operational reports", "संचालन रिपोर्ट", "कामकाज अहवाल"],
  finance: ["Booking revenue", "बुकिंग राजस्व", "बुकिंग महसूल"],
  notifications: ["Notification delivery and cost", "सूचना वितरण और लागत", "सूचना वितरण आणि खर्च"],
  onboarding: ["Hospital onboarding", "अस्पताल पंजीकरण", "रुग्णालय नोंदणी"],
  confirmed: ["Confirmed visits", "पुष्ट मुलाकातें", "निश्चित भेटी"],
  active: ["Active visits", "सक्रिय मुलाकातें", "सक्रिय भेटी"],
  completed: ["Completed consultations", "पूर्ण परामर्श", "पूर्ण सल्लामसलती"],
  cancelled: ["Voluntary cancellations", "स्वैच्छिक रद्दीकरण", "स्वेच्छेने रद्द"],
  noShows: ["No-shows", "अनुपस्थित मुलाकातें", "गैरहजर भेटी"],
  disrupted: ["Hospital disruptions", "अस्पताल की बाधाएँ", "रुग्णालयातील व्यत्यय"],
  missedVisits: ["Visits with missed tokens", "छूटे टोकन वाली मुलाकातें", "टोकन चुकलेल्या भेटी"],
  missedEvents: ["Recorded missed-token events", "दर्ज छूटे टोकन की घटनाएँ", "नोंदविलेल्या चुकलेल्या टोकन घटना"],
  recalledVisits: ["Recalled visits", "दोबारा बुलायी गई मुलाकातें", "पुन्हा बोलावलेल्या भेटी"],
  recallEvents: ["Recorded recall events", "दर्ज पुनः बुलाने की घटनाएँ", "नोंदविलेल्या पुन्हा बोलावण्याच्या घटना"],
  returnedVisits: ["Visits with verified returns", "सत्यापित वापसी वाली मुलाकातें", "पडताळलेल्या परतीच्या भेटी"],
  returnEvents: ["Verified return events", "सत्यापित वापसी घटनाएँ", "पडताळलेल्या परतीच्या घटना"],
  walkIn: ["Walk-in visits", "सीधे आए मरीजों की मुलाकातें", "थेट आलेल्या रुग्णांच्या भेटी"],
  online: ["Online visits", "ऑनलाइन मुलाकातें", "ऑनलाइन भेटी"],
  paidAtBooking: ["Paid at booking", "बुकिंग पर भुगतान", "बुकिंगवेळी सशुल्क"],
  regularAtBooking: ["Regular at booking", "बुकिंग पर नियमित", "बुकिंगवेळी नियमित"],
  unclassifiedBooking: ["Unclassified booking fee", "अवर्गीकृत बुकिंग शुल्क", "अवर्गीकृत बुकिंग शुल्क"],
  verifiedUpgrades: ["Verified upgrades", "सत्यापित अपग्रेड", "पडताळलेले अपग्रेड"],
  verifiedArrivals: ["Verified arrivals", "सत्यापित आगमन", "पडताळलेली हजेरी"],
  visitsWithOwnActivity: ["Visits handled by you", "आपकी संभाली मुलाकातें", "तुम्ही हाताळलेल्या भेटी"],
  capturedUpiPaise: ["Gross UPI collections", "कुल UPI संग्रह", "एकूण UPI संकलन"],
  capturedCashPaise: ["Gross cash collections", "कुल नकद संग्रह", "एकूण रोख संकलन"],
  cashCollections: ["Cash collections", "नकद संग्रह", "रोख संकलन"],
  unappliedBalancePaise: ["Unapplied balance", "अनावंटित शेष", "न वाटप केलेली शिल्लक"],
  refundObligationsPaise: ["Outstanding refunds", "लंबित धनवापसी", "प्रलंबित परतावे"],
  hospitalCashOutstandingPaise: ["Outstanding hospital cash", "अस्पताल का बकाया नकद", "रुग्णालयाची बाकी रोख रक्कम"],
  bookingToArrival: ["Booking to arrival", "बुकिंग से आगमन", "बुकिंग ते आगमन"],
  bookingToEntry: ["Booking to consultation", "बुकिंग से परामर्श", "बुकिंग ते सल्लामसलत"],
  arrivalToEntry: ["Arrival to consultation", "आगमन से परामर्श", "आगमन ते सल्लामसलत"],
  consultation: ["Consultation duration", "परामर्श अवधि", "सल्लामसलतीचा कालावधी"],
  valid: ["Valid observations", "मान्य अवलोकन", "वैध निरीक्षणे"],
  missing: ["Missing observations", "अनुपलब्ध अवलोकन", "अनुपलब्ध निरीक्षणे"],
  mean: ["Mean", "औसत", "सरासरी"],
  median: ["Median", "माध्यिका", "मध्यक"],
  p90: ["90th percentile", "90वाँ प्रतिशतक", "90 वा शततमक"],
  under15: ["Under 15 minutes", "15 मिनट से कम", "15 मिनिटांपेक्षा कमी"],
  from15To29: ["15 to under 30 minutes", "15 से 30 मिनट से कम", "15 ते 30 मिनिटांपेक्षा कमी"],
  from30To59: ["30 to under 60 minutes", "30 से 60 मिनट से कम", "30 ते 60 मिनिटांपेक्षा कमी"],
  atLeast60: ["60 minutes or more", "60 मिनट या अधिक", "60 मिनिटे किंवा अधिक"],
  bookingHour: ["Bookings by hour", "घंटे के अनुसार बुकिंग", "तासानुसार बुकिंग"],
  bookingWeekday: ["Bookings by weekday", "सप्ताह के दिन के अनुसार बुकिंग", "आठवड्याच्या दिवसानुसार बुकिंग"],
  arrivalHour: ["Verified arrivals by hour", "घंटे के अनुसार सत्यापित आगमन", "तासानुसार पडताळलेले आगमन"],
  scheduledDutyMinutes: ["Scheduled duty minutes", "निर्धारित ड्यूटी मिनट", "नियोजित कर्तव्य मिनिटे"],
  verifiedScheduledDutyMinutes: ["Scheduled minutes with verified attendance", "सत्यापित उपस्थिति वाले ड्यूटी मिनट", "पडताळलेली हजेरी असलेली कर्तव्य मिनिटे"],
  approvedLeaveDays: ["Approved leave days", "स्वीकृत अवकाश दिवस", "मंजूर रजेचे दिवस"],
  verifiedAbsenceDays: ["Verified absence days", "सत्यापित अनुपस्थिति दिवस", "पडताळलेले गैरहजेरी दिवस"],
  capacityDays: ["Days with capacity evidence", "क्षमता प्रमाण वाले दिन", "क्षमता पुरावा असलेले दिवस"],
  approvedCapacity: ["Approved capacity", "स्वीकृत क्षमता", "मंजूर क्षमता"],
  confirmedCapacityUse: ["Confirmed demand", "पुष्ट माँग", "निश्चित मागणी"],
  outstandingReservations: ["Outstanding reservations", "लंबित आरक्षण", "प्रलंबित आरक्षणे"],
  availableGeneral: ["Available general allocations", "उपलब्ध सामान्य आवंटन", "उपलब्ध सामान्य वाटप"],
  availableProtectedWalkIn: ["Available protected walk-in allocations", "उपलब्ध सुरक्षित वॉक-इन आवंटन", "उपलब्ध संरक्षित वॉक-इन वाटप"],
  availableCabinMinutes: ["Available cabin minutes", "उपलब्ध केबिन मिनट", "उपलब्ध केबिन मिनिटे"],
  occupiedCabinMinutes: ["Occupied cabin minutes", "व्यस्त केबिन मिनट", "व्याप्त केबिन मिनिटे"],
  logical: ["Logical notifications", "अद्वितीय सूचनाएँ", "स्वतंत्र सूचना"],
  escalated: ["Escalated essential failures", "आगे भेजी गई आवश्यक विफलताएँ", "पुढे पाठविलेले आवश्यक अपयश"],
  paidBookings: ["Paid bookings with notifications", "सूचना वाली सशुल्क बुकिंग", "सूचना असलेल्या सशुल्क भेटी"],
  paidSyntheticPaise: ["Synthetic messaging cost for paid bookings", "सशुल्क बुकिंग की परीक्षण संदेश लागत", "सशुल्क भेटींचा चाचणी संदेश खर्च"],
  submitted: ["Submitted attempts", "भेजने के प्रयास", "पाठवण्याचे प्रयत्न"],
  accepted: ["Accepted attempts", "स्वीकृत प्रयास", "स्वीकृत प्रयत्न"],
  delivered: ["Verified deliveries", "सत्यापित वितरण", "पडताळलेले वितरण"],
  failed: ["Permanent failures", "स्थायी विफलताएँ", "कायमचे अपयश"],
  unknown: ["Unknown outcomes", "अज्ञात परिणाम", "अज्ञात निकाल"],
  retries: ["Retries", "पुनः प्रयास", "पुन्हा प्रयत्न"],
  fallback: ["Fallback attempts", "वैकल्पिक प्रयास", "पर्यायी प्रयत्न"],
  syntheticPaise: ["Synthetic cost (paise)", "परीक्षण लागत (पैसे)", "चाचणी खर्च (पैसे)"],
  debit: ["Debit (paise)", "डेबिट (पैसे)", "डेबिट (पैसे)"],
  credit: ["Credit (paise)", "क्रेडिट (पैसे)", "क्रेडिट (पैसे)"],
  count: ["Count", "संख्या", "संख्या"],
  scope: ["Scope", "दायरा", "व्याप्ती"],
  start: ["Start date", "प्रारंभ दिनांक", "सुरुवातीची तारीख"],
  endExclusive: ["End date (exclusive)", "अंतिम तिथि (शामिल नहीं)", "अंतिम तारीख (समाविष्ट नाही)"],
  zone: ["Timezone", "समय क्षेत्र", "वेळ क्षेत्र"],
  asOf: ["Data as of", "इस समय तक के आँकड़े", "या वेळेपर्यंतची आकडेवारी"],
  generatedAt: ["Generated at", "बनाने का समय", "निर्मितीची वेळ"],
  definition: ["Metric definitions", "मापदंड परिभाषाएँ", "मोजमाप व्याख्या"],
  policy_required: ["Detailed figures require an approved privacy policy.", "विस्तृत आँकड़ों के लिए स्वीकृत गोपनीयता नीति चाहिए।", "तपशीलवार आकडेवारीसाठी मंजूर गोपनीयता धोरण आवश्यक आहे."],
  small_cohort: ["Small groups may be masked.", "छोटे समूहों के आँकड़े छिपाए जा सकते हैं।", "लहान गटांची आकडेवारी लपवली जाऊ शकते."],
  insufficient_data: ["Insufficient observations", "अपर्याप्त अवलोकन", "अपुरेशी निरीक्षणे"],
};

export function reportLabel(key: string, language: ReportLanguage) {
  return labels[key]?.[language === "hi" ? 1 : language === "mr" ? 2 : 0] ?? key.replaceAll("_", " ");
}

export function reportTimestamp(value: string, language: ReportLanguage, zone: string) {
  return new Intl.DateTimeFormat(language + "-IN", { dateStyle: "medium", timeStyle: "short", timeZone: zone, hour12: true }).format(new Date(value));
}

export function reportRows(report: ReportData, language: ReportLanguage, generatedAt: string) {
  const label = (key: string) => reportLabel(key, language);
  const rows: Array<Array<string | number>> = [
    [label(report.scope.kind)],
    [label("scope"), [report.scope.role, report.scope.hospital, report.scope.department, report.scope.doctor].filter(Boolean).join(" / ")],
    [label("start"), report.start], [label("endExclusive"), report.endExclusive], [label("zone"), report.zone],
    [label("generatedAt"), reportTimestamp(generatedAt, language, report.zone)],
    [label("asOf"), reportTimestamp(report.asOf, language, report.zone)], [label("definition"), report.definition],
  ];
  function include(key: string, value: unknown, group: string) {
    if (typeof value === "number" || typeof value === "string") rows.push([group, label(key), typeof value === "string" ? label(value) : value]);
    else if (value === null) rows.push([group, label(key), label("insufficient_data")]);
    else if (typeof value === "object") {
      for (const [name, entry] of Object.entries(value)) include(name, entry, [group, label(key)].filter(Boolean).join(" / "));
    }
  }
  for (const [key, value] of Object.entries(report.data)) include(key, value, "");
  return rows;
}

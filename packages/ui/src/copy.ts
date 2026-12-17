export type Locale = "en" | "hi" | "mr";
export const languages = { en: "English", hi: "हिन्दी", mr: "मराठी" };
const words = {
  disconnected: ["Offline", "ऑफ़लाइन", "ऑफलाइन"],
  outdated: ["Stale", "पुरानी जानकारी", "जुनी माहिती"],
  sample: ["Component preview", "घटक पूर्वावलोकन", "घटकांचे पूर्वावलोकन"],
  demo: ["Sample data", "नमूना डेटा", "नमुना माहिती"],
  settings: ["Preferences", "प्राथमिकताएँ", "पसंती"],
  scale: ["Text size", "अक्षर का आकार", "अक्षरांचा आकार"],
  senior: ["Senior Citizen Mode", "वरिष्ठ नागरिक मोड", "ज्येष्ठ नागरिक मोड"],
  low: ["Low data", "कम डेटा", "कमी डेटा"],
  language: ["Language", "भाषा", "भाषा"],
  close: ["Close", "बंद करें", "बंद करा"],
  queue: ["Queue", "कतार", "रांग"],
  records: ["Records", "रिकॉर्ड", "नोंदी"],
  forms: ["Forms", "फ़ॉर्म", "अर्ज"],
  states: ["Feedback", "संदेश", "संदेश"],
  display: ["Display", "डिस्प्ले", "फलक"],
  title: ["Queue overview", "कतार की जानकारी", "रांगेची माहिती"],
  current: ["Now serving", "अभी बारी", "सध्याचा क्रमांक"],
  next: ["Up next", "अगली बारी", "पुढील क्रमांक"],
  position: ["Position", "स्थान", "स्थान"],
  cabin: ["Cabin", "कक्ष", "कक्ष"],
  token: ["Token", "टोकन", "टोकन"],
  recalled: ["Called again", "फिर बुलाया", "पुन्हा बोलावले"],
  booked: ["Booked", "बुक किया गया", "नोंदणी झाली"],
  arrived: ["Checked in", "आगमन दर्ज", "आगमन नोंदवले"],
  consult: ["In consultation", "परामर्श जारी", "तपासणी सुरू"],
  completed: ["Completed", "पूरा हुआ", "पूर्ण झाले"],
  cancelled: ["Cancelled", "रद्द", "रद्द"],
  absent: ["No-show", "अनुपस्थित", "गैरहजर"],
  skipped: ["Skipped", "बारी छूटी", "क्रमांक चुकला"],
  delayed: ["Delayed", "देरी", "विलंब"],
  paused: ["Paused", "रुका हुआ", "थांबले आहे"],
  offline: [
    "Offline. Check your connection.",
    "ऑफ़लाइन। कनेक्शन जाँचें।",
    "ऑफलाइन. जोडणी तपासा.",
  ],
  stale: [
    "Out of date. Refresh before acting.",
    "पुरानी जानकारी। पहले रीफ़्रेश करें।",
    "जुनी माहिती. आधी रिफ्रेश करा.",
  ],
  loading: ["Loading…", "लोड हो रहा है…", "लोड होत आहे…"],
  empty: [
    "No matches. Change your filter.",
    "कोई मेल नहीं। फ़िल्टर बदलें।",
    "नोंदी नाहीत. फिल्टर बदला.",
  ],
  error: [
    "Could not load. Try again.",
    "लोड नहीं हुआ। फिर कोशिश करें।",
    "माहिती मिळाली नाही. पुन्हा प्रयत्न करा.",
  ],
  partial: [
    "Some details are unavailable.",
    "कुछ विवरण उपलब्ध नहीं हैं।",
    "काही तपशील उपलब्ध नाहीत.",
  ],
  permission: [
    "Access restricted to authorized staff.",
    "केवल अधिकृत कर्मियों को अनुमति है।",
    "फक्त अधिकृत कर्मचाऱ्यांना प्रवेश आहे.",
  ],
  available: ["Available", "उपलब्ध", "उपलब्ध"],
  limited: ["Limited", "सीमित", "मर्यादित"],
  unavailable: ["Unavailable", "अनुपलब्ध", "अनुपलब्ध"],
  sponsored: ["Sponsored", "प्रायोजित", "प्रायोजित"],
  status: ["Status", "स्थिति", "स्थिती"],
  all: ["All", "सभी", "सर्व"],
  previous: ["Previous", "पिछला", "मागील"],
  forward: ["Next", "अगला", "पुढील"],
  time: ["Time", "समय", "वेळ"],
  code: ["Sample code", "नमूना कोड", "नमुना कोड"],
  hint: [
    "Enter four digits. Use sample data only.",
    "चार अंक डालें। केवल नमूना डेटा डालें।",
    "चार अंक भरा. फक्त नमुना माहिती वापरा.",
  ],
  invalid: ["Use exactly four digits.", "ठीक चार अंक डालें।", "नेमके चार अंक भरा."],
  check: ["Check code", "कोड जाँचें", "कोड तपासा"],
  valid: [
    "Format checked. Nothing was sent.",
    "प्रारूप सही है। कुछ नहीं भेजा गया।",
    "स्वरूप बरोबर आहे. काहीही पाठवले नाही.",
  ],
  clear: ["Clear", "मिटाएँ", "पुसा"],
  confirm: ["Clear the sample code?", "नमूना कोड मिटाएँ?", "नमुना कोड पुसायचा?"],
  choice: ["Visit options", "मुलाकात के विकल्प", "भेटीचे पर्याय"],
  today: ["Today", "आज", "आज"],
  tomorrow: ["Tomorrow", "कल", "उद्या"],
} satisfies Record<string, [string, string, string]>;
export function copy(locale: Locale) {
  const i = { en: 0, hi: 1, mr: 2 }[locale];
  return Object.fromEntries(
    Object.entries(words).map(([k, v]) => [k, v[i]]),
  ) as Record<keyof typeof words, string>;
}
export function formats(locale: Locale, timeZone: string) {
  const tag = locale + "-IN";
  return {
    date: new Intl.DateTimeFormat(tag, { dateStyle: "medium", timeZone }),
    time: new Intl.DateTimeFormat(tag, {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone,
    }),
    money: new Intl.NumberFormat(tag, { style: "currency", currency: "INR" }),
    plural: new Intl.PluralRules(tag),
  };
}

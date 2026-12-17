import type { Locale } from "@ocaise/ui";

export const localize =
  (locale: Locale) => (en: string, hi: string, mr: string) =>
    ({ en, hi, mr })[locale];

export function common(locale: Locale) {
  const t = localize(locale);
  return {
    signIn: t("Sign in", "साइन इन करें", "साइन इन करा"),
    home: t("Home", "होम", "मुख्यपृष्ठ"),
    find: t("Find care", "खोजें", "शोधा"),
    live: t("Live visit", "लाइव कतार", "थेट रांग"),
    appointments: t("Appointments", "अपॉइंटमेंट", "भेटी"),
    profile: t("Profile", "प्रोफ़ाइल", "प्रोफाइल"),
    book: t("Book Appointment", "अपॉइंटमेंट बुक करें", "भेट बुक करा"),
    privacy: t("Privacy", "गोपनीयता", "गोपनीयता"),
    terms: t("Booking terms", "बुकिंग की शर्तें", "बुकिंगच्या अटी"),
    support: t("Support", "सहायता", "मदत"),
    wait: t("Virtual Waiting Room", "वर्चुअल वेटिंग रूम", "व्हर्च्युअल वेटिंग रूम"),
    sample: t("Example", "उदाहरण", "उदाहरण"),
    ticket: t("Your token", "आपका टोकन", "तुमचे टोकन"),
    cabin: t("Cabin 3", "कक्ष 3", "कक्ष 3"),
    calling: t("Now calling", "अभी बुलाया गया", "आता बोलावले"),
    skip: t("Skip to content", "सामग्री पर जाएँ", "मजकुरावर जा"),
    nav: t("Main navigation", "मुख्य नेविगेशन", "मुख्य नेव्हिगेशन"),
    offline: t(
      "You’re offline. Reconnect before continuing.",
      "आप ऑफ़लाइन हैं। आगे बढ़ने से पहले फिर से कनेक्ट करें।",
      "तुम्ही ऑफलाइन आहात. पुढे जाण्यापूर्वी पुन्हा कनेक्ट करा.",
    ),
  };
}

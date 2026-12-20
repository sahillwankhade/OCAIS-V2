import { Button, type Locale } from "@ocaise/ui";
import { localize } from "../copy";

export function Support({ locale, preview }: { locale: Locale; preview: boolean }) {
  const t = localize(locale);
  return (
    <>
      <div className="record-details">
        <details>
          <summary>
            {t(
              "I was charged but have no booking",
              "पैसे कटे पर बुकिंग नहीं मिली",
              "पैसे कापले पण नोंदणी झाली नाही",
            )}
          </summary>
          <p>
            {t(
              "Check your payment and appointment history before paying again. Keep the payment reference for support. Never share a PIN or one-time code.",
              "फिर से भुगतान करने से पहले भुगतान और अपॉइंटमेंट की जानकारी जाँचें। सहायता के लिए भुगतान संदर्भ संभालें। PIN या OTP कभी साझा न करें।",
              "पुन्हा पैसे भरण्यापूर्वी देयक आणि भेटींच्या नोंदी तपासा. मदतीसाठी व्यवहाराचा संदर्भ जपून ठेवा. PIN किंवा OTP कधीही सांगू नका.",
            )}
          </p>
          <div className="row">
            <a className="record-text-link" href="#payments">
              {t("Payment history", "भुगतान का इतिहास", "देयकांचा इतिहास")}
            </a>
            <a className="record-text-link" href="#appointments">
              {t("Appointments", "अपॉइंटमेंट", "भेटी")}
            </a>
          </div>
        </details>
        <details>
          <summary>
            {t(
              "Can the service fee be returned?",
              "क्या सेवा शुल्क वापस मिल सकता है?",
              "सेवा शुल्क परत मिळू शकते का?",
            )}
          </summary>
          <p>
            {t(
              "The fee is non-refundable if you cancel or miss your visit. Ask OCAIS support to review a duplicate or incorrect charge, a failed debit, a service you did not receive or a hospital disruption.",
              "खुद रद्द करने या न आने पर शुल्क वापस नहीं मिलता। दोहरे या गलत शुल्क, असफल डेबिट, सेवा न मिलने या अस्पताल में व्यवधान के लिए OCAIS सहायता से समीक्षा का अनुरोध करें।",
              "स्वतः रद्द केल्यास किंवा भेट चुकल्यास शुल्क परत मिळत नाही. दुहेरी किंवा चुकीचे शुल्क, अयशस्वी व्यवहार, न मिळालेली सेवा किंवा रुग्णालयातील व्यत्यय यासाठी OCAIS कडे तपासणीची विनंती करा.",
            )}
          </p>
        </details>
        <details>
          <summary>
            {t(
              "The queue stopped updating",
              "कतार की जानकारी नहीं बदल रही",
              "रांगेची माहिती अद्ययावत होत नाही",
            )}
          </summary>
          <p>
            {t(
              "Check your connection and reopen your live visit. At the hospital, follow the display and announcements or ask reception for help.",
              "कनेक्शन जाँचें और कतार फिर से खोलें। अस्पताल में डिस्प्ले और घोषणाओं पर ध्यान दें या स्वागत कक्ष से मदद लें।",
              "जोडणी तपासून रांग पुन्हा उघडा. रुग्णालयात फलक आणि घोषणांकडे लक्ष द्या किंवा स्वागत कक्षात मदत मागा.",
            )}
          </p>
          <a className="record-text-link" href="#live">
            {t("View live visit", "कतार देखें", "रांग पहा")}
          </a>
        </details>
        <details>
          <summary>
            {t(
              "I need help with my account",
              "मुझे खाते में सहायता चाहिए",
              "माझ्या खात्यासाठी मदत हवी आहे",
            )}
          </summary>
          <p>
            {t(
              "If you lost your phone or authenticator, ask your hospital for help verifying your identity. For missing walk-in records, take your slip to reception for verification.",
              "फ़ोन या प्रमाणक खोने पर पहचान सत्यापन के लिए अस्पताल से मदद लें। वॉक-इन रिकॉर्ड नहीं दिखने पर सत्यापन के लिए पर्ची स्वागत कक्ष में ले जाएँ।",
              "फोन किंवा प्रमाणक हरवल्यास ओळख पडताळणीसाठी रुग्णालयाची मदत घ्या. थेट भेटीची नोंद दिसत नसल्यास पडताळणीसाठी पावती स्वागत कक्षात घेऊन जा.",
            )}
          </p>
          <div className="row">
            <a className="record-text-link" href="#link-walk-in">
              {t("Link a walk-in visit", "वॉक-इन भेट जोड़ें", "थेट भेट जोडा")}
            </a>
            <a className="record-text-link" href="#security">
              {t(
                "Security and privacy",
                "सुरक्षा और गोपनीयता",
                "सुरक्षा आणि गोपनीयता",
              )}
            </a>
          </div>
        </details>
      </div>
      <div className="row">
        <Button disabled kind="secondary">
          {t("Request support", "सहायता का अनुरोध करें", "मदत मागा")}
        </Button>
        <small>
          {preview ? t(
            "Requests are unavailable in this preview.",
            "इस नमूने में अनुरोध नहीं भेज सकते।",
            "या नमुन्यात विनंती पाठवता येत नाही.",
          ) : t(
            "Online support requests are unavailable. For visit or payment assistance, ask hospital reception.",
            "ऑनलाइन सहायता अनुरोध उपलब्ध नहीं हैं। भेंट या भुगतान की सहायता के लिए अस्पताल के रिसेप्शन से पूछें।",
            "ऑनलाइन मदत विनंती उपलब्ध नाही. भेट किंवा देयकाच्या मदतीसाठी रुग्णालयाच्या स्वागत कक्षाशी संपर्क साधा.",
          )}
        </small>
      </div>
    </>
  );
}

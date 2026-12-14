import { common, localize } from "./copy";
import { usePatient } from "./preferences";

export function Guide() {
  const {
    prefs: { locale },
  } = usePatient();
  const t = localize(locale);
  const c = common(locale);
  const steps = [
    [
      t("Choose a doctor", "डॉक्टर चुनें", "डॉक्टर निवडा"),
      t(
        "Sign in to search by name, specialty or location. Review today’s queue and join without choosing a time slot.",
        "नाम, विशेषज्ञता या स्थान से खोजने के लिए साइन इन करें। आज की कतार देखें और समय स्लॉट चुने बिना जुड़ें।",
        "नाव, विशेषता किंवा ठिकाणानुसार शोधण्यासाठी साइन इन करा. आजची रांग पहा आणि वेळेचा स्लॉट न निवडता सहभागी व्हा.",
      ),
    ],
    [
      t("Check your token", "टोकन देखें", "टोकन पाहा"),
      t(
        "After booking is confirmed, follow your turn in the Virtual Waiting Room. The estimated wait can change.",
        "बुकिंग की पुष्टि के बाद वर्चुअल वेटिंग रूम में अपनी बारी देखें। अनुमानित समय बदल सकता है।",
        "बुकिंग निश्चित झाल्यावर व्हर्च्युअल वेटिंग रूममध्ये तुमचा क्रम पाहा. अंदाजित वेळ बदलू शकते.",
      ),
    ],
    [
      t(
        "Listen for your token",
        "अपने टोकन का बुलावा सुनें",
        "तुमच्या टोकनचा पुकारा ऐका",
      ),
      t(
        "Your confirmed booking is already in the queue. When you arrive, you can record arrival at reception or use the hospital’s authorized QR scanner.",
        "आपकी पुष्ट बुकिंग पहले से कतार में है। पहुँचने पर आप रिसेप्शन या अस्पताल के अधिकृत QR स्कैनर से आगमन दर्ज कर सकते हैं।",
        "तुमची निश्चित नोंदणी आधीच रांगेत आहे. पोहोचल्यावर स्वागत कक्षात किंवा रुग्णालयाच्या अधिकृत QR स्कॅनरने हजेरी नोंदवू शकता.",
      ),
    ],
  ];
  const faq = [
    [
      t(
        "Can I book for tomorrow?",
        "क्या मैं कल के लिए बुक कर सकता हूँ?",
        "उद्यासाठी बुकिंग करता येते का?",
      ),
      t(
        "Appointments are for the same day in the hospital’s local time. A follow-up reminder does not reserve a time.",
        "अपॉइंटमेंट अस्पताल के स्थानीय समय के अनुसार उसी दिन के लिए है। अगली मुलाकात की याद से समय आरक्षित नहीं होता।",
        "रुग्णालयाच्या स्थानिक वेळेनुसार फक्त आजची भेट बुक करता येते. पुढील भेटीच्या आठवणीने वेळ राखीव होत नाही.",
      ),
    ],
    [
      t(
        "Does paying change my place?",
        "क्या भुगतान से मेरी बारी बदलेगी?",
        "पैसे दिल्यास माझा क्रम बदलेल का?",
      ),
      t(
        "No. Adding private tracking to a walk-in keeps your original token, arrival status and place in the queue.",
        "नहीं। निजी ट्रैकिंग जोड़ने पर आपका टोकन, आगमन की स्थिति और कतार में स्थान वही रहते हैं।",
        "नाही. खाजगी ट्रॅकिंग घेतले तरी तुमचे टोकन, आगमनाची नोंद आणि रांगेतील क्रम तोच राहतो.",
      ),
    ],
    [
      t(
        "What if the hospital cancels?",
        "अगर अस्पताल रद्द करे तो क्या होगा?",
        "रुग्णालयाने भेट रद्द केल्यास काय होईल?",
      ),
      t(
        "Ask the hospital about a replacement visit. A hospital-initiated change needs your agreement and carries no second service fee.",
        "दूसरी अपॉइंटमेंट के लिए अस्पताल से पूछें। अस्पताल द्वारा बदलाव के लिए आपकी सहमति चाहिए और दोबारा सेवा शुल्क नहीं लगता।",
        "पर्यायी भेटीसाठी रुग्णालयाला विचारा. रुग्णालयाने केलेल्या बदलासाठी तुमची संमती हवी आणि पुन्हा सेवा शुल्क लागत नाही.",
      ),
    ],
    [
      t(
        "Can I visit without a smartphone?",
        "क्या बिना स्मार्टफ़ोन के आ सकता हूँ?",
        "स्मार्टफोनशिवाय भेट देता येते का?",
      ),
      t(
        "Yes. Ask reception for a walk-in slip and follow the display and announcements at the hospital.",
        "हाँ। रिसेप्शन से पर्ची लें और अस्पताल की स्क्रीन और घोषणाओं पर ध्यान दें।",
        "होय. स्वागत कक्षात पावती मागा आणि रुग्णालयातील फलक व घोषणांकडे लक्ष द्या.",
      ),
    ],
  ];
  return (
    <>
      <section id="guide" tabIndex={-1}>
        <h2>{t("How it works", "कैसे काम करता है", "कसे काम करते")}</h2>
        <ol>
          {steps.map(([title, body], i) => (
            <li key={i}>
              <span aria-hidden="true">{i + 1}</span>
              <h3>{title}</h3>
              <p>{body}</p>
            </li>
          ))}
        </ol>
      </section>
      <section id="fees" tabIndex={-1} className="text-split">
        <div>
          <h2>
            {t(
              "One queue. Two ways to join.",
              "एक कतार। जुड़ने के दो तरीके।",
              "एक रांग. सामील होण्याचे दोन मार्ग.",
            )}
          </h2>
          <p>
            {t(
              "Paying never changes your priority or your care.",
              "भुगतान से आपकी प्राथमिकता या इलाज नहीं बदलता।",
              "पैसे दिल्याने प्राधान्य किंवा उपचार बदलत नाहीत.",
            )}
          </p>
        </div>
        <div>
          <h3>
            {t("Regular walk-in", "सामान्य वॉक-इन", "नियमित वॉक-इन")} <b>₹0</b>
          </h3>
          <p>
            {t(
              "Get a slip at reception. Follow the hospital display and announcements.",
              "रिसेप्शन पर पर्ची लें। अस्पताल की स्क्रीन देखें और घोषणाएँ सुनें।",
              "स्वागत कक्षात पावती घ्या. रुग्णालयातील फलक पाहा आणि घोषणा ऐका.",
            )}
          </p>
          <h3>
            {t(
              "Online booking or paid walk-in",
              "ऑनलाइन बुकिंग या सशुल्क वॉक-इन",
              "ऑनलाइन बुकिंग किंवा सशुल्क वॉक-इन",
            )}{" "}
            <b>₹20</b>
          </h3>
          <p>
            {t(
              "Includes private tracking, wait estimates and travel alerts in the Virtual Waiting Room. Taxes included, no surcharge.",
              "वर्चुअल वेटिंग रूम में निजी ट्रैकिंग, प्रतीक्षा का अनुमान और यात्रा अलर्ट शामिल हैं। कर सहित, कोई अतिरिक्त शुल्क नहीं।",
              "व्हर्च्युअल वेटिंग रूममध्ये खाजगी ट्रॅकिंग, प्रतीक्षेचा अंदाज आणि प्रवासाच्या सूचना मिळतात. कर समाविष्ट, अतिरिक्त शुल्क नाही.",
            )}
          </p>
          <p className="refund">
            {t(
              "The ₹20 fee is non-refundable if you cancel or miss your visit.",
              "आपके रद्द करने या न आने पर ₹20 वापस नहीं मिलेंगे।",
              "तुम्ही भेट रद्द केल्यास किंवा न आल्यास ₹20 परत मिळणार नाहीत.",
            )}
          </p>
        </div>
      </section>
      <section id="faq" tabIndex={-1} className="text-split">
        <h2>
          {t(
            "Frequently asked questions",
            "अक्सर पूछे जाने वाले सवाल",
            "नेहमी विचारले जाणारे प्रश्न",
          )}
        </h2>
        <div>
          {faq.map(([question, answer], i) => (
            <details key={i}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>
      <div className="help-info">
        <section id="support" tabIndex={-1}>
          <h2>{c.support}</h2>
          <p>
            {t(
              "Ask reception for check-in or account help. For a duplicate charge, failed debit or missing booking, check payment history and contact support before paying again.",
              "चेक इन या खाते के लिए रिसेप्शन से मदद लें। दो बार पैसे कटने, असफल भुगतान या बुकिंग न दिखने पर दोबारा भुगतान से पहले इतिहास देखें और सहायता लें।",
              "नोंदणी किंवा खात्यासाठी स्वागत कक्षात मदत मागा. दोनदा पैसे वजा झाल्यास, व्यवहार अयशस्वी झाल्यास किंवा भेट दिसत नसल्यास पुन्हा पैसे देण्यापूर्वी इतिहास तपासा आणि मदत घ्या.",
            )}
          </p>
        </section>
        <section id="privacy" tabIndex={-1}>
          <h2>{c.privacy}</h2>
          <p>
            {t(
              "Keep sign-in codes private. Booking for a family member does not give access to medical information. A Digital Patient Card identifies a profile, it cannot sign you in.",
              "साइन इन कोड निजी रखें। परिवार के लिए बुकिंग से चिकित्सा जानकारी देखने का अधिकार नहीं मिलता। डिजिटल रोगी कार्ड से पहचान होती है, साइन इन नहीं।",
              "साइन इन कोड गुप्त ठेवा. कुटुंबासाठी बुकिंग केल्याने वैद्यकीय माहिती पाहण्याचा अधिकार मिळत नाही. डिजिटल रुग्ण कार्ड हे ओळखीसाठी आहे, साइन इनसाठी नाही.",
            )}
          </p>
        </section>
      </div>
    </>
  );
}

"use client";

import { useEffect, useState } from "react";

export type AuthLanguage = "en" | "hi" | "mr";
const translations: Record<"hi" | "mr", Record<string, string>> = {
  hi: {
    "OTP delivery preference": "OTP वितरण प्राथमिकता",
    "WhatsApp preferred (local SMS fixture)": "WhatsApp प्राथमिक (स्थानीय SMS परीक्षण)",
    "SMS alternative": "SMS विकल्प",
    "Keep session active": "सत्र सक्रिय रखें",
    "Lock session": "सत्र लॉक करें",
    "Checking session. Protected access is paused.":
      "सत्र की जाँच हो रही है। सुरक्षित पहुँच रुकी हुई है।",
    "Hospital and role": "अस्पताल और भूमिका",
    "Select hospital and role": "अस्पताल और भूमिका चुनें",
    "Switch context": "अस्पताल या भूमिका बदलें",
    "Could not switch context. Sign in again if your session has changed.":
      "अस्पताल या भूमिका बदल नहीं सके। यदि आपका सत्र बदल गया है, तो फिर से साइन इन करें।",
    "Patient portal": "रोगी पोर्टल",
    "Hospital portal": "अस्पताल पोर्टल",
    "Platform administration": "प्लेटफ़ॉर्म प्रशासन",
    "Sign in with your mobile number": "मोबाइल नंबर से साइन इन करें",
    "Check your messages": "अपने संदेश देखें",
    "Sign in to your portal": "अपने पोर्टल में साइन इन करें",
    "Enter your authenticator code": "प्रमाणक कोड दर्ज करें",
    "Set up your patient profile": "अपनी रोगी प्रोफ़ाइल बनाएँ",
    "Set up your authenticator": "प्रमाणक सेट करें",
    "Use a one-time code to sign in or create a patient profile.":
      "एक बार इस्तेमाल होने वाले कोड से साइन इन करें या रोगी प्रोफ़ाइल बनाएँ।",
    "This version uses SMS. WhatsApp with an SMS fallback is not available yet.":
      "इस संस्करण में कोड SMS से मिलता है। पहले WhatsApp और फिर ज़रूरत पर SMS का विकल्प अभी उपलब्ध नहीं है।",
    "Enter all six digits.": "सभी छह अंक दर्ज करें।",
    "The request timed out. Check your connection and sign in again.":
      "अनुरोध का समय समाप्त हो गया। कनेक्शन जाँचें और फिर से साइन इन करें।",
    "Prefer not to say": "बताना नहीं चाहता/चाहती",
    "“Prefer not to say” is not available yet. You can ask for help at the hospital.":
      "“बताना नहीं चाहता/चाहती” अभी उपलब्ध नहीं है। आप अस्पताल में मदद माँग सकते हैं।",
    "OCAIS uses these details and your verified mobile number to create your profile.":
      "OCAIS इन जानकारियों और आपके सत्यापित मोबाइल नंबर से आपकी प्रोफ़ाइल बनाता है।",
    Privacy: "गोपनीयता",
    "Enable JavaScript to sign in or ask hospital staff for help in person.":
      "साइन इन करने के लिए JavaScript चालू करें या अस्पताल में कर्मचारियों से मदद माँगें।",
    "Use the six-digit code sent to {phone}.":
      "{phone} पर भेजा गया छह अंकों का कोड दर्ज करें।",
    "Open your authenticator app and enter the current six-digit code.":
      "अपना प्रमाणक ऐप खोलें और वर्तमान छह अंकों का कोड दर्ज करें।",
    "Your session ended. Sign in again to continue.":
      "आपका सत्र समाप्त हो गया है। जारी रखने के लिए फिर से साइन इन करें।",
    "Mobile number": "मोबाइल नंबर",
    "Keep me signed in on this device for up to 30 days":
      "इस डिवाइस पर मुझे अधिकतम 30 दिनों तक साइन इन रखें",
    Hospital: "अस्पताल",
    "Select your hospital": "अपना अस्पताल चुनें",
    "Loading hospitals": "अस्पताल लोड हो रहे हैं",
    "Retry hospital directory": "अस्पताल सूची फिर से लोड करें",
    Role: "भूमिका",
    Doctor: "डॉक्टर",
    Receptionist: "रिसेप्शनिस्ट",
    "Hospital administrator": "अस्पताल प्रशासक",
    "Staff account": "कर्मचारी खाता",
    "Staff account ID": "कर्मचारी खाता ID",
    "Administrator account ID": "प्रशासक खाता ID",
    PIN: "पिन",
    Password: "पासवर्ड",
    Show: "दिखाएँ",
    Hide: "छिपाएँ",
    password: "पासवर्ड",
    "Setting up this account for the first time?":
      "क्या इस खाते को पहली बार सेट कर रहे हैं?",
    "Enrollment invitation": "नामांकन आमंत्रण",
    "QR code for authenticator setup": "प्रमाणक सेटअप के लिए QR कोड",
    "Manual setup key": "मैन्युअल सेटअप कुंजी",
    "Six-digit code": "छह अंकों का कोड",
    "Full name": "पूरा नाम",
    Age: "आयु",
    Gender: "लिंग",
    "Select an option": "एक विकल्प चुनें",
    Female: "महिला",
    Male: "पुरुष",
    Other: "अन्य",
    "Please wait…": "कृपया प्रतीक्षा करें…",
    "Send code": "कोड भेजें",
    "Create profile": "प्रोफ़ाइल बनाएँ",
    Continue: "जारी रखें",
    "Verify code": "कोड सत्यापित करें",
    "Resend in {seconds}s": "{seconds} सेकंड में फिर भेजें",
    "Resend code": "कोड फिर भेजें",
    "Change mobile number": "मोबाइल नंबर बदलें",
    "Can’t sign in?": "साइन इन नहीं कर पा रहे हैं?",
    "Contact your hospital if you lost the phone or authenticator or have an existing patient record. Staff will need to verify your identity before making any changes.":
      "फ़ोन या प्रमाणक खो जाने पर, या पहले से रोगी रिकॉर्ड होने पर अपने अस्पताल से संपर्क करें। बदलाव से पहले कर्मचारी आपकी पहचान सत्यापित करेंगे।",
    "Contact the authorized platform operator through your approved recovery channel.":
      "स्वीकृत रिकवरी माध्यम से अधिकृत प्लेटफ़ॉर्म ऑपरेटर से संपर्क करें।",
    "Set up an approved account": "स्वीकृत खाता सेट करें",
    "Appointment case ID": "नियुक्ति प्रकरण आईडी",
    "Contact verification code": "संपर्क सत्यापन कोड",
    "Back to sign in": "साइन इन पर वापस जाएँ",
    "Account setup could not be confirmed. Contact your authorized platform operator.":
      "खाता सेटअप की पुष्टि नहीं हुई। अपने अधिकृत प्लेटफ़ॉर्म ऑपरेटर से संपर्क करें।",
    "Get help recovering your account": "खाता वापस पाने में सहायता लें",
    "Enter the recovery code, if you received one":
      "अगर रिकवरी कोड मिला है, तो उसे दर्ज करें",
    "Give this reference to authorized hospital staff. You can still request care without account access.":
      "यह संदर्भ अधिकृत अस्पताल कर्मियों को दें। खाते के बिना भी आप देखभाल का अनुरोध कर सकते हैं।",
    "An eligible appeal will be reviewed. You can ask the hospital for help in person.":
      "पात्र अपील की समीक्षा होगी। मदद के लिए आप अस्पताल जा सकते हैं।",
    "Create a reference for staffed help. If you have an approved invitation, use it with your reference.":
      "अस्पताल से सहायता के लिए संदर्भ बनाएँ। स्वीकृत आमंत्रण हो तो उसके साथ अपना संदर्भ दर्ज करें।",
    "Recovery reference": "खाता रिकवरी संदर्भ",
    "Create recovery reference": "रिकवरी संदर्भ बनाएँ",
    "Submit an appeal": "अपील जमा करें",
    "Contact your hospital administrator for credential recovery and a new enrollment invitation.":
      "क्रेडेंशियल रिकवरी और नए नामांकन आमंत्रण के लिए अस्पताल प्रशासक से संपर्क करें।",
    "This request could not be completed. Try again.":
      "अनुरोध पूरा नहीं हुआ। फिर से प्रयास करें।",
    "The portal could not connect. Try again.":
      "पोर्टल से संपर्क नहीं हो सका। फिर से प्रयास करें।",
    Authenticator: "प्रमाणक",
    "Sign in again if your session is more than five minutes old before you change this setting.":
      "यह सेटिंग बदलने से पहले, यदि आपका सत्र पाँच मिनट से पुराना है तो फिर से साइन इन करें।",
    "Authenticator settings are unavailable.": "प्रमाणक सेटिंग उपलब्ध नहीं हैं।",
    "Set up authenticator": "प्रमाणक सेट करें",
    "Scan in your authenticator app": "अपने प्रमाणक ऐप में स्कैन करें",
    "Six-digit authenticator code": "छह अंकों का प्रमाणक कोड",
    "Verify and enable": "सत्यापित करके चालू करें",
    "Remove authenticator and sign out": "प्रमाणक हटाएँ और साइन आउट करें",
    "Authenticator enabled.": "प्रमाणक चालू हो गया है।",
    "Try again after signing in.": "साइन इन करने के बाद फिर से प्रयास करें।",
    "Staff account recovery": "कर्मचारी खाते की रिकवरी",
    "Recovery action": "रिकवरी कार्रवाई",
    "Reset staff PIN": "कर्मचारी पिन रीसेट करें",
    "Reset authenticator": "प्रमाणक रीसेट करें",
    "Your administrator PIN": "आपका प्रशासक पिन",
    "New staff PIN": "नया कर्मचारी पिन",
    "Confirm recovery": "रिकवरी की पुष्टि करें",
    "Previous sessions were revoked.": "पिछले सत्र निरस्त कर दिए गए हैं।",
    "Recovery could not be completed.": "रिकवरी पूरी नहीं हो सकी।",
    "Share this one-time invitation with the verified employee through the approved channel.":
      "यह एक बार इस्तेमाल होने वाला आमंत्रण सत्यापित कर्मचारी को स्वीकृत माध्यम से दें।",
    "Sign out": "साइन आउट",
    "Signing out…": "साइन आउट हो रहा है…",
    "Could not sign out. Try again.": "साइन आउट नहीं हो सका। फिर से प्रयास करें।",
    "Patient dashboard": "रोगी डैशबोर्ड",
    "Doctor dashboard": "डॉक्टर डैशबोर्ड",
    "Reception dashboard": "रिसेप्शन डैशबोर्ड",
    "Hospital administration": "अस्पताल प्रशासन",
    Station: "स्टेशन",
    "Refreshing your session": "आपका सत्र रीफ़्रेश हो रहा है",
    "Try again": "फिर से प्रयास करें",
    English: "अंग्रेज़ी",
    Hindi: "हिन्दी",
    Marathi: "मराठी",
    Language: "भाषा",
    "We could not verify the details. Try again or use account recovery.":
      "जानकारी सत्यापित नहीं हो सकी। फिर से प्रयास करें या खाता रिकवरी का उपयोग करें।",
    "Enter a valid mobile number.": "मान्य मोबाइल नंबर दर्ज करें।",
    "We could not create this profile. Contact the hospital if you have an existing record.":
      "प्रोफ़ाइल नहीं बन सकी। पहले से रिकॉर्ड होने पर अस्पताल से संपर्क करें।",
    "Authentication is temporarily unavailable.": "प्रमाणीकरण अभी उपलब्ध नहीं है।",
    "This request could not be completed.": "अनुरोध पूरा नहीं हुआ।",
    "Hospital directory unavailable.": "अस्पताल सूची उपलब्ध नहीं है।",
    "Sign in to continue.": "जारी रखने के लिए साइन इन करें।",
    "Authenticator settings unavailable.": "प्रमाणक सेटिंग उपलब्ध नहीं हैं।",
    "Session refresh in progress. Try again.":
      "सत्र रीफ़्रेश हो रहा है। फिर से प्रयास करें।",
    "Invalid authentication request.": "अमान्य प्रमाणीकरण अनुरोध।",
    "Choose a stronger 8–16 digit PIN.": "अधिक सुरक्षित ८–१६ अंकों का पिन चुनें।",
    "Sign-in was interrupted. Start again.": "साइन इन बाधित हुआ। फिर से शुरू करें।",
  },
  mr: {
    "OTP delivery preference": "OTP वितरण प्राधान्य",
    "WhatsApp preferred (local SMS fixture)": "WhatsApp प्राधान्य (स्थानिक SMS चाचणी)",
    "SMS alternative": "SMS पर्याय",
    "Keep session active": "सत्र सक्रिय ठेवा",
    "Lock session": "सत्र लॉक करा",
    "Checking session. Protected access is paused.":
      "सत्र तपासत आहे. सुरक्षित प्रवेश थांबवला आहे.",
    "Hospital and role": "रुग्णालय आणि भूमिका",
    "Select hospital and role": "रुग्णालय आणि भूमिका निवडा",
    "Switch context": "रुग्णालय किंवा भूमिका बदला",
    "Could not switch context. Sign in again if your session has changed.":
      "रुग्णालय किंवा भूमिका बदलता आली नाही. सत्र बदलले असल्यास पुन्हा साइन इन करा.",
    "Patient portal": "रुग्ण पोर्टल",
    "Hospital portal": "रुग्णालय पोर्टल",
    "Platform administration": "प्लॅटफॉर्म प्रशासन",
    "Sign in with your mobile number": "मोबाईल क्रमांकाने साइन इन करा",
    "Check your messages": "आपले संदेश तपासा",
    "Sign in to your portal": "आपल्या पोर्टलमध्ये साइन इन करा",
    "Enter your authenticator code": "प्रमाणक कोड प्रविष्ट करा",
    "Set up your patient profile": "आपली रुग्ण प्रोफाइल तयार करा",
    "Set up your authenticator": "प्रमाणक सेट करा",
    "Use a one-time code to sign in or create a patient profile.":
      "एकदाच वापरता येणाऱ्या कोडने साइन इन करा किंवा रुग्ण प्रोफाइल तयार करा.",
    "This version uses SMS. WhatsApp with an SMS fallback is not available yet.":
      "या आवृत्तीत कोड SMS ने मिळतो. आधी WhatsApp आणि नंतर गरज पडल्यास SMS हा पर्याय अद्याप उपलब्ध नाही.",
    "Enter all six digits.": "सर्व सहा अंक प्रविष्ट करा.",
    "The request timed out. Check your connection and sign in again.":
      "विनंतीची वेळ संपली. कनेक्शन तपासा आणि पुन्हा साइन इन करा.",
    "Prefer not to say": "सांगायचे नाही",
    "“Prefer not to say” is not available yet. You can ask for help at the hospital.":
      "“सांगायचे नाही” हा पर्याय अद्याप उपलब्ध नाही. रुग्णालयात मदत मागू शकता.",
    "OCAIS uses these details and your verified mobile number to create your profile.":
      "OCAIS या माहितीवरून आणि तुमच्या सत्यापित मोबाईल क्रमांकावरून तुमचे प्रोफाइल तयार करते.",
    Privacy: "गोपनीयता",
    "Enable JavaScript to sign in or ask hospital staff for help in person.":
      "साइन इन करण्यासाठी JavaScript सुरू करा किंवा रुग्णालयातील कर्मचाऱ्यांची मदत घ्या.",
    "Use the six-digit code sent to {phone}.":
      "{phone} वर पाठवलेला सहा अंकी कोड प्रविष्ट करा.",
    "Open your authenticator app and enter the current six-digit code.":
      "प्रमाणक अॅप उघडा आणि सध्याचा सहा अंकी कोड प्रविष्ट करा.",
    "Your session ended. Sign in again to continue.":
      "आपले सत्र संपले आहे. पुढे जाण्यासाठी पुन्हा साइन इन करा.",
    "Mobile number": "मोबाईल क्रमांक",
    "Keep me signed in on this device for up to 30 days":
      "या उपकरणावर मला जास्तीत जास्त ३० दिवस साइन इन ठेवा",
    Hospital: "रुग्णालय",
    "Select your hospital": "आपले रुग्णालय निवडा",
    "Loading hospitals": "रुग्णालये लोड होत आहेत",
    "Retry hospital directory": "रुग्णालय यादी पुन्हा लोड करा",
    Role: "भूमिका",
    Doctor: "डॉक्टर",
    Receptionist: "रिसेप्शनिस्ट",
    "Hospital administrator": "रुग्णालय प्रशासक",
    "Staff account": "कर्मचारी खाते",
    "Staff account ID": "कर्मचारी खाते ID",
    "Administrator account ID": "प्रशासक खाते ID",
    PIN: "पिन",
    Password: "पासवर्ड",
    Show: "दाखवा",
    Hide: "लपवा",
    password: "पासवर्ड",
    "Setting up this account for the first time?":
      "हे खाते पहिल्यांदाच सेट करत आहात?",
    "Enrollment invitation": "नोंदणी आमंत्रण",
    "QR code for authenticator setup": "प्रमाणक सेटअपसाठी QR कोड",
    "Manual setup key": "स्वतः प्रविष्ट करण्याची सेटअप की",
    "Six-digit code": "सहा अंकी कोड",
    "Full name": "पूर्ण नाव",
    Age: "वय",
    Gender: "लिंग",
    "Select an option": "पर्याय निवडा",
    Female: "स्त्री",
    Male: "पुरुष",
    Other: "इतर",
    "Please wait…": "कृपया थांबा…",
    "Send code": "कोड पाठवा",
    "Create profile": "प्रोफाइल तयार करा",
    Continue: "पुढे जा",
    "Verify code": "कोड सत्यापित करा",
    "Resend in {seconds}s": "{seconds} सेकंदांनी पुन्हा पाठवा",
    "Resend code": "कोड पुन्हा पाठवा",
    "Change mobile number": "मोबाईल क्रमांक बदला",
    "Can’t sign in?": "साइन इन होत नाही?",
    "Contact your hospital if you lost the phone or authenticator or have an existing patient record. Staff will need to verify your identity before making any changes.":
      "फोन किंवा प्रमाणक हरवल्यास, किंवा आधीची रुग्ण नोंद असल्यास रुग्णालयाशी संपर्क साधा. बदल करण्यापूर्वी कर्मचारी तुमची ओळख तपासतील.",
    "Contact the authorized platform operator through your approved recovery channel.":
      "मंजूर पुनर्प्राप्ती माध्यमातून अधिकृत प्लॅटफॉर्म ऑपरेटरशी संपर्क साधा.",
    "Set up an approved account": "मंजूर खाते सेट करा",
    "Appointment case ID": "नियुक्ती प्रकरण आयडी",
    "Contact verification code": "संपर्क पडताळणी कोड",
    "Back to sign in": "साइन इनकडे परत जा",
    "Account setup could not be confirmed. Contact your authorized platform operator.":
      "खाते सेटअपची पुष्टी झाली नाही. आपल्या अधिकृत प्लॅटफॉर्म ऑपरेटरशी संपर्क साधा.",
    "Get help recovering your account": "खाते परत मिळवण्यासाठी मदत घ्या",
    "Enter the recovery code, if you received one":
      "रिकव्हरी कोड मिळाला असल्यास तो प्रविष्ट करा",
    "Give this reference to authorized hospital staff. You can still request care without account access.":
      "हा संदर्भ अधिकृत रुग्णालय कर्मचाऱ्यांना द्या. खात्यात प्रवेश नसला तरी सेवा मागता येतात.",
    "An eligible appeal will be reviewed. You can ask the hospital for help in person.":
      "पात्र अपिलाची तपासणी केली जाईल. मदतीसाठी तुम्ही रुग्णालयात जाऊ शकता.",
    "Create a reference for staffed help. If you have an approved invitation, use it with your reference.":
      "रुग्णालयाच्या मदतीसाठी संदर्भ तयार करा. मंजूर आमंत्रण असल्यास ते संदर्भासह वापरा.",
    "Recovery reference": "खाते पुनर्प्राप्ती संदर्भ",
    "Create recovery reference": "पुनर्प्राप्ती संदर्भ तयार करा",
    "Submit an appeal": "अपील सादर करा",
    "Contact your hospital administrator for credential recovery and a new enrollment invitation.":
      "क्रेडेन्शियल पुनर्प्राप्ती आणि नवीन नोंदणी आमंत्रणासाठी रुग्णालय प्रशासकाशी संपर्क साधा.",
    "This request could not be completed. Try again.":
      "विनंती पूर्ण झाली नाही. पुन्हा प्रयत्न करा.",
    "The portal could not connect. Try again.":
      "पोर्टलशी संपर्क होऊ शकला नाही. पुन्हा प्रयत्न करा.",
    Authenticator: "प्रमाणक",
    "Sign in again if your session is more than five minutes old before you change this setting.":
      "ही सेटिंग बदलण्यापूर्वी, सत्र पाच मिनिटांपेक्षा जुने असल्यास पुन्हा साइन इन करा.",
    "Authenticator settings are unavailable.": "प्रमाणक सेटिंग उपलब्ध नाहीत.",
    "Set up authenticator": "प्रमाणक सेट करा",
    "Scan in your authenticator app": "आपल्या प्रमाणक अॅपमध्ये स्कॅन करा",
    "Six-digit authenticator code": "सहा अंकी प्रमाणक कोड",
    "Verify and enable": "सत्यापित करून सुरू करा",
    "Remove authenticator and sign out": "प्रमाणक काढा आणि साइन आउट करा",
    "Authenticator enabled.": "प्रमाणक सुरू झाले आहे.",
    "Try again after signing in.": "साइन इन केल्यानंतर पुन्हा प्रयत्न करा.",
    "Staff account recovery": "कर्मचारी खाते पुनर्प्राप्ती",
    "Recovery action": "पुनर्प्राप्ती कृती",
    "Reset staff PIN": "कर्मचारी पिन रीसेट करा",
    "Reset authenticator": "प्रमाणक रीसेट करा",
    "Your administrator PIN": "आपला प्रशासक पिन",
    "New staff PIN": "नवीन कर्मचारी पिन",
    "Confirm recovery": "पुनर्प्राप्तीची पुष्टी करा",
    "Previous sessions were revoked.": "मागील सत्रे रद्द केली आहेत.",
    "Recovery could not be completed.": "पुनर्प्राप्ती पूर्ण झाली नाही.",
    "Share this one-time invitation with the verified employee through the approved channel.":
      "हे एकदाच वापरता येणारे आमंत्रण मंजूर माध्यमातून सत्यापित कर्मचाऱ्याला द्या.",
    "Sign out": "साइन आउट",
    "Signing out…": "साइन आउट होत आहे…",
    "Could not sign out. Try again.": "साइन आउट झाले नाही. पुन्हा प्रयत्न करा.",
    "Patient dashboard": "रुग्ण डॅशबोर्ड",
    "Doctor dashboard": "डॉक्टर डॅशबोर्ड",
    "Reception dashboard": "रिसेप्शन डॅशबोर्ड",
    "Hospital administration": "रुग्णालय प्रशासन",
    Station: "स्टेशन",
    "Refreshing your session": "आपले सत्र रीफ्रेश होत आहे",
    "Try again": "पुन्हा प्रयत्न करा",
    English: "इंग्रजी",
    Hindi: "हिंदी",
    Marathi: "मराठी",
    Language: "भाषा",
    "We could not verify the details. Try again or use account recovery.":
      "तपशील सत्यापित करता आले नाहीत. पुन्हा प्रयत्न करा किंवा खाते पुनर्प्राप्ती वापरा.",
    "Enter a valid mobile number.": "योग्य मोबाईल क्रमांक प्रविष्ट करा.",
    "We could not create this profile. Contact the hospital if you have an existing record.":
      "प्रोफाइल तयार झाली नाही. आधीची नोंद असल्यास रुग्णालयाशी संपर्क साधा.",
    "Authentication is temporarily unavailable.": "प्रमाणीकरण सध्या उपलब्ध नाही.",
    "This request could not be completed.": "विनंती पूर्ण झाली नाही.",
    "Hospital directory unavailable.": "रुग्णालय यादी उपलब्ध नाही.",
    "Sign in to continue.": "पुढे जाण्यासाठी साइन इन करा.",
    "Authenticator settings unavailable.": "प्रमाणक सेटिंग उपलब्ध नाहीत.",
    "Session refresh in progress. Try again.":
      "सत्र रीफ्रेश होत आहे. पुन्हा प्रयत्न करा.",
    "Invalid authentication request.": "अवैध प्रमाणीकरण विनंती.",
    "Choose a stronger 8–16 digit PIN.": "अधिक सुरक्षित ८–१६ अंकी पिन निवडा.",
    "Sign-in was interrupted. Start again.":
      "साइन इनमध्ये अडथळा आला. पुन्हा सुरू करा.",
  },
};

export function translate(
  language: AuthLanguage,
  value: string,
  values: Record<string, string | number> = {},
) {
  const template =
    language === "en" ? value : (translations[language][value] ?? value);
  return template.replace(/\{(\w+)\}/gu, (_, key: string) =>
    String(values[key] ?? ""),
  );
}

export function useAuthLanguage() {
  const [language, setLanguage] = useState<AuthLanguage | null>(null);
  useEffect(() => {
    const update = (event?: Event) => {
      let stored: string | null = null;
      if (event instanceof CustomEvent) stored = event.detail;
      else {
        try {
          stored = window.localStorage.getItem("ocais-auth-language");
        } catch {
          stored = document.documentElement.lang;
        }
      }
      const next = stored === "hi" || stored === "mr" ? stored : "en";
      document.documentElement.lang = next;
      setLanguage(next);
    };
    update();
    window.addEventListener("storage", update);
    window.addEventListener("ocais-auth-language", update);
    return () => {
      window.removeEventListener("storage", update);
      window.removeEventListener("ocais-auth-language", update);
    };
  }, []);
  const choose = (next: AuthLanguage) => {
    try {
      window.localStorage.setItem("ocais-auth-language", next);
    } catch {
      /* Keep the current tab usable when storage is blocked. */
    }
    window.dispatchEvent(
      new CustomEvent("ocais-auth-language", { detail: next }),
    );
  };
  return {
    language: language ?? "en",
    ready: language !== null,
    choose,
    t: (value: string, values?: Record<string, string | number>) =>
      translate(language ?? "en", value, values),
  };
}

export function AuthLanguagePicker() {
  const { language, ready, choose, t } = useAuthLanguage();
  return (
    <label className="flex items-center gap-2 text-sm text-slate-700">
      <span>{t("Language")}</span>
      <select
        name="auth-language"
        disabled={!ready}
        aria-label={t("Language")}
        className="rounded border border-slate-400 bg-white px-2 py-1 text-slate-950"
        value={language}
        onChange={(event) => choose(event.target.value as AuthLanguage)}
      >
        <option value="en" lang="en">
          English
        </option>
        <option value="hi" lang="hi">
          हिन्दी
        </option>
        <option value="mr" lang="mr">
          मराठी
        </option>
      </select>
    </label>
  );
}

export function LocalizedText({ value }: { value: string }) {
  const { t } = useAuthLanguage();
  return <>{t(value)}</>;
}

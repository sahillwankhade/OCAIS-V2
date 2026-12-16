import { createContext, useContext } from "react";
export const Locale = createContext(0);
const words: Record<string, string[]> = Object.fromEntries(
  `Language|भाषा|भाषा
Simulate operator|नमूना संचालक|नमुना संचालक
Period|अवधि|कालावधी
Daily|दैनिक|दैनिक
Weekly|साप्ताहिक|साप्ताहिक
Monthly|मासिक|मासिक
Yearly|वार्षिक|वार्षिक
Custom|चुनी अवधि|निवडलेला कालावधी
Completed|पूर्ण|पूर्ण
Waiting|प्रतीक्षा|प्रतीक्षेत
Disrupted|बाधित|व्यत्यय
Booking revenue|बुकिंग आय|नोंदणी उत्पन्न
Cash collected|नकद संग्रह|रोख जमा
Awaiting remittance|बकाया जमा|बाकी रक्कम
Platform status|प्लैटफ़ॉर्म की स्थिति|प्रणालीची स्थिती
Active / registered|सक्रिय / पंजीकृत|सक्रिय / नोंदणीकृत
Awaiting verification|सत्यापन लंबित|पडताळणी प्रलंबित
Active doctors|सक्रिय डॉक्टर|सक्रिय डॉक्टर
Approvals|अनुमोदन|मंजुरी
Delivery failures|विफल संदेश|अयशस्वी संदेश
Open cases|खुले मामले|प्रलंबित प्रकरणे
Branch|शाखा|शाखा
Onboarding|पंजीकरण|नोंदणी
Service health|सेवा स्थिति|सेवा स्थिती
Search branches|शाखा खोजें|शाखा शोधा
Lifecycle|चरण|टप्पा
All|सभी|सर्व
Active|सक्रिय|सक्रिय
Draft|मसौदा|मसुदा
Verification|सत्यापन|पडताळणी
Updated|अद्यतन|अद्ययावत
Register branch|शाखा पंजीकरण|शाखा नोंदणी
Reason|कारण|कारण
Evidence reference|प्रमाण संदर्भ|पुरावा संदर्भ
Identity|पहचान|ओळख
Contact|संपर्क|संपर्क
Representative|प्रतिनिधि|प्रतिनिधी
Evidence|प्रमाण|पुरावा
Profile|प्रोफ़ाइल|प्रोफाइल
Administrator|प्रशासक|प्रशासक
Review|समीक्षा|पुनरावलोकन
Official name|आधिकारिक नाम|अधिकृत नाव
Hospital type|अस्पताल का प्रकार|रुग्णालय प्रकार
Full name|पूरा नाम|पूर्ण नाव
City|शहर|शहर
State|राज्य|राज्य
Country|देश|देश
Approve|स्वीकार करें|मंजूर करा
Reject|अस्वीकार करें|नाकारा
Request corrections|सुधार माँगें|दुरुस्ती मागवा
Report scope|रिपोर्ट का दायरा|अहवालाची व्याप्ती
Reconciliation|मिलान|ताळमेळ
Amount|राशि|रक्कम
Visits|भेंट|भेटी
Day|दिन|दिवस
Paid|सशुल्क|सशुल्क
Regular|नियमित|नियमित
Status|स्थिति|स्थिती
Action|कार्रवाई|कृती
Retry|पुनः प्रयास|पुन्हा प्रयत्न
Audience|प्राप्तकर्ता|प्राप्तकर्ता
Scope|दायरा|व्याप्ती
Permission|अनुमति|परवानगी
No matching records|कोई रिकॉर्ड नहीं|नोंदी आढळल्या नाहीत`
    .split("\n")
    .map((line) => [line.split("|")[0], line.split("|")]),
);
export function useText(index?: number) {
  const locale = useContext(Locale);
  return (key: string) => words[key]?.[index ?? locale] ?? key;
}

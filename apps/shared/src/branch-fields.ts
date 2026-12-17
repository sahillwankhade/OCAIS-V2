export const fields = {
  name: ["Official name", "आधिकारिक नाम", "अधिकृत नाव"],
  type: ["Hospital type", "अस्पताल प्रकार", "रुग्णालय प्रकार"],
  ownership: ["Ownership", "स्वामित्व", "मालकी"],
  parent: ["Parent organization", "मूल संस्था", "मूळ संस्था"],
  address: ["Address line 1", "पता 1", "पत्ता 1"],
  address2: ["Address line 2", "पता 2", "पत्ता 2"],
  locality: ["Locality", "इलाका", "परिसर"],
  village: ["Village or taluka", "गाँव या तालुका", "गाव किंवा तालुका"],
  landmark: ["Landmark", "निकट स्थान", "जवळची खूण"],
  city: ["City", "शहर", "शहर"],
  district: ["District", "ज़िला", "जिल्हा"],
  state: ["State", "राज्य", "राज्य"],
  pin: ["PIN code", "पिन कोड", "पिन कोड"],
  country: ["Country", "देश", "देश"],
  phone: ["Primary phone", "मुख्य फ़ोन", "मुख्य फोन"],
  email: ["Official email", "आधिकारिक ईमेल", "अधिकृत ईमेल"],
  secondary: ["Secondary phone", "वैकल्पिक फ़ोन", "दुसरा फोन"],
  reception: ["Reception contact", "स्वागत संपर्क", "स्वागत संपर्क"],
  enquiry: ["Enquiry contact", "पूछताछ", "चौकशी"],
  whatsapp: ["WhatsApp contact", "WhatsApp संपर्क", "WhatsApp संपर्क"],
  emergency: ["Emergency contact", "आपात संपर्क", "आपत्कालीन संपर्क"],
  representative: ["Representative", "प्रतिनिधि", "प्रतिनिधी"],
  designation: ["Designation", "पद", "पद"],
  repPhone: ["Representative phone", "प्रतिनिधि फ़ोन", "प्रतिनिधी फोन"],
  repEmail: ["Representative email", "प्रतिनिधि ईमेल", "प्रतिनिधी ईमेल"],
  displayName: ["Display name", "प्रदर्शित नाम", "दर्शनी नाव"],
  logo: ["Logo", "लोगो", "लोगो"],
  photos: ["Photos", "फ़ोटो", "छायाचित्रे"],
  established: ["Year established", "स्थापना वर्ष", "स्थापना वर्ष"],
  description: ["Description", "विवरण", "वर्णन"],
  website: ["Website", "वेबसाइट", "संकेतस्थळ"],
  coordinates: ["Map coordinates", "मानचित्र निर्देशांक", "नकाशा निर्देशांक"],
  license: [
    "Registration applicability",
    "पंजीकरण की आवश्यकता",
    "नोंदणीची आवश्यकता",
  ],
  registration: ["Registration number", "पंजीकरण नंबर", "नोंदणी क्रमांक"],
  authority: ["Registering authority", "पंजीकरण प्राधिकरण", "नोंदणी प्राधिकरण"],
  issued: ["Issue date", "जारी दिनांक", "जारी दिनांक"],
  expires: ["Expiry date", "समाप्ति तिथि", "मुदत"],
  dateException: [
    "Reason dates do not apply",
    "तारीख लागू न होने का कारण",
    "तारखा लागू नसण्याचे कारण",
  ],
  exemption: ["Basis for exemption", "छूट का आधार", "सुटीचा आधार"],
  identityProof: ["Identity evidence", "पहचान प्रमाण", "ओळख पुरावा"],
  addressProof: ["Address evidence", "पता प्रमाण", "पत्त्याचा पुरावा"],
  contactProof: ["Verified contacts", "सत्यापित संपर्क", "पडताळलेले संपर्क"],
  authorityProof: [
    "Representative authority",
    "प्रतिनिधि अनुमति",
    "प्रतिनिधी अधिकार",
  ],
  licenceProof: ["Licence evidence", "लाइसेंस प्रमाण", "परवाना पुरावा"],
  organizationProof: [
    "Organization authorization",
    "संस्था अनुमति",
    "संस्था अधिकार",
  ],
  adminName: ["Administrator name", "प्रशासक नाम", "प्रशासक नाव"],
  adminEmail: ["Administrator email", "प्रशासक ईमेल", "प्रशासक ईमेल"],
  employee: ["Employee ID", "कर्मचारी आईडी", "कर्मचारी क्रमांक"],
  adminDesignation: ["Administrator designation", "प्रशासक पद", "प्रशासक पद"],
  employment: ["Employment type", "रोजगार प्रकार", "रोजगार प्रकार"],
  joining: ["Joining date", "कार्य आरंभ", "रुजू दिनांक"],
  adminAuthority: [
    "Representative confirmation",
    "प्रतिनिधि पुष्टि",
    "प्रतिनिधी पुष्टी",
  ],
  mobile: ["Mobile", "मोबाइल", "मोबाइल"],
  alternate: ["Alternate contact", "अन्य संपर्क", "पर्यायी संपर्क"],
  photo: ["Staff photo", "कर्मचारी फ़ोटो", "कर्मचारी छायाचित्र"],
  language: ["Preferred language", "भाषा", "भाषा"],
  theme: ["Theme", "थीम", "थीम"],
  endDate: ["Employment end", "कार्य समाप्ति", "सेवा समाप्ती"],
  department: ["Department", "विभाग", "विभाग"],
  shift: ["Shift", "पाली", "पाळी"],
  primaryDesignation: ["Primary designation", "मुख्य पद", "मुख्य पद"],
  authorizationProof: [
    "Supporting authorization",
    "अनुमति प्रमाण",
    "अधिकार पुरावा",
  ],
};
export const keys = Object.keys(fields) as (keyof typeof fields)[];
export const required = new Set(
  "name type ownership address locality city district state pin country phone email representative designation repPhone repEmail license identityProof addressProof contactProof authorityProof adminName adminEmail employee adminDesignation employment joining adminAuthority".split(
    " ",
  ),
);

export const groups = [
  "name type ownership parent",
  "address address2 locality village landmark city district state pin country phone email secondary reception enquiry whatsapp emergency",
  "representative designation repPhone repEmail",
  "license registration authority issued expires dateException exemption identityProof addressProof contactProof authorityProof licenceProof organizationProof",
  "displayName logo photos established description website coordinates",
  "adminName adminEmail employee adminDesignation employment joining adminAuthority mobile alternate photo language theme endDate department shift primaryDesignation authorizationProof",
].map((names) => names.split(" ") as (keyof typeof fields)[]);

export function validDraft(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return false;
  const profile = input as Record<string, string>;
  if (
    !profile.name?.trim() ||
    !Object.entries(profile).every(
      ([key, value]) =>
        Object.hasOwn(fields, key) &&
        typeof value === "string" &&
        value.length <=
          (key.endsWith("Proof") || ["logo", "photos", "photo"].includes(key)
            ? 300000
            : 500),
    )
  )
    return false;
  for (const key of ["logo", "photos", "photo"]) {
    if (
      profile[key] &&
      !/^data:image\/(?:png|jpeg);base64,[a-zA-Z0-9+/]+=*$/u.test(profile[key])
    )
      return false;
  }
  if (profile.established && !/^[1-9]\d{3}$/.test(profile.established))
    return false;
  if (profile.coordinates) {
    const pair = profile.coordinates.split(",");
    if (
      pair.length !== 2 ||
      pair.some(
        (part, i) =>
          !part.trim() || !(Math.abs(Number(part)) <= (i ? 180 : 90)),
      )
    )
      return false;
  }
  return !profile.website || /^https?:\/\/[^\s]+$/.test(profile.website);
}

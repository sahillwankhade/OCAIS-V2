import { useState } from "react";
import { Icon } from "@ocaise/ui/src/icons";
import { matches, people, useLabels, type Person, type Visit } from "./visits";

export function Identify({
  visits,
  choose,
  offline,
}: {
  visits: Visit[];
  choose: (p: Person) => void;
  offline: boolean;
}) {
  const { t, links, blocked } = useLabels();
  const [query, setQuery] = useState(""),
    [register, setRegister] = useState(false),
    [error, setError] = useState("");
  const q = query
    .trim()
    .toUpperCase()
    .replace(/^CARD-/, "");
  const records = visits
    .filter((v) => matches(v, q) || v.person.mobile === q)
    .map((v) => v.person);
  const results =
    q === "0000000001"
      ? people.slice(0, 2)
      : q === "0000000002"
        ? [people[2]]
        : [...people, ...records]
            .filter((p) => p.id === q || records.includes(p))
            .filter((p, i, a) => a.findIndex((x) => x.id === p.id) === i);
  const denied = q === "P000" || (q.startsWith("WI-") && !records.length);
  const lookup = t("Find patient", "रोगी खोजें", "रुग्ण शोधा");
  const add = t("Assisted registration", "सहायता से पंजीकरण", "सहाय्याने नोंदणी");
  const [age, setAge] = useState("");
  const minor = age !== "" && Number(age) < 18;
  return (
    <section className="panel stack identify">
      <div className="bar">
        <h2>{register ? add : lookup}</h2>
        <button
          className="quiet"
          onClick={() => {
            setRegister(!register);
            setError("");
          }}
        >
          {register ? lookup : add}
        </button>
      </div>
      <small>
        {t(
          "Use fictional details only. Refresh clears this practice session.",
          "केवल काल्पनिक विवरण डालें। रीफ़्रेश करने पर अभ्यास मिटेगा।",
          "फक्त काल्पनिक माहिती वापरा. रिफ्रेश केल्यावर सराव मिटेल.",
        )}
      </small>
      {register ? (
        <form
          className="stack"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const name = String(data.get("name")).trim();
            const phone = String(data.get("phone"));
            if (
              !name ||
              (minor && !String(data.get("guardian")).trim()) ||
              ["0000000001", "0000000002"].includes(phone) ||
              [...people, ...visits.map((v) => v.person)].some(
                (p) =>
                  p.mobile === phone ||
                  p.name.toLowerCase() === name.toLowerCase(),
              )
            ) {
              setError(
                t(
                  "Possible duplicate or missing name. Check existing records first.",
                  "नाम अधूरा या रिकॉर्ड मिल सकता है। पहले खोजें।",
                  "नाव अपूर्ण किंवा आधीची नोंद असू शकते. आधी शोधा.",
                ),
              );
              return;
            }
            choose({
              id: "NEW" + (visits.length + 1),
              name,
              mobile: phone,
              link: "unlinked",
            });
          }}
        >
          <div className="form-grid">
            <label>
              {t("Full name", "पूरा नाम", "पूर्ण नाव")}
              <input name="name" autoComplete="off" maxLength={60} required />
            </label>
            <label>
              {t("Mobile number", "मोबाइल नंबर", "मोबाइल क्रमांक")}
              <input
                name="phone"
                autoComplete="off"
                inputMode="numeric"
                maxLength={10}
                pattern="[0-9]{10}"
                required
              />
            </label>
            <label>
              {t("Age", "आयु", "वय")}
              <input
                type="number"
                min="0"
                max="125"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                required
              />
            </label>
            <label>
              {t("Gender", "लिंग", "लिंग")}
              <select required defaultValue="">
                <option value="">{t("Select", "चुनें", "निवडा")}</option>
                <option>{t("Female", "महिला", "स्त्री")}</option>
                <option>{t("Male", "पुरुष", "पुरुष")}</option>
                <option>{t("Other", "अन्य", "इतर")}</option>
                <option>
                  {t("Prefer not to say", "बताना नहीं चाहते", "सांगू इच्छित नाही")}
                </option>
              </select>
            </label>
          </div>
          {minor && (
            <label>
              {t(
                "Authorized guardian and relationship",
                "अधिकृत अभिभावक और संबंध",
                "अधिकृत पालक व नाते",
              )}
              <input name="guardian" maxLength={60} required />
            </label>
          )}
          <p>
            {t(
              "Check for duplicates. Use details only for this visit. No online account or smartphone needed for ordinary care.",
              "दोहरी प्रविष्टि जाँचें। विवरण केवल इस भेट के लिए हैं। सामान्य देखभाल के लिए ऑनलाइन खाता या स्मार्टफोन आवश्यक नहीं।",
              "दुबार नोंद तपासा. माहिती फक्त या भेटीसाठी आहे. सामान्य सेवेसाठी खाते किंवा स्मार्टफोन आवश्यक नाही.",
            )}
          </p>
          <label className="check">
            <input type="checkbox" required />
            {t(
              "Privacy explained and patient or guardian consent obtained",
              "गोपनीयता समझाई और रोगी या अभिभावक की सहमति ली",
              "गोपनीयता समजावली व रुग्ण किंवा पालकांची संमती घेतली",
            )}
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={offline}>
            {t("Use sample record", "नमूना रिकॉर्ड चुनें", "नमुना नोंद निवडा")}
          </button>
        </form>
      ) : (
        <>
          <label>
            {t(
              "Mobile, patient ID, card or visit reference",
              "मोबाइल, रोगी ID, कार्ड या संदर्भ",
              "मोबाइल, रुग्ण ID, कार्ड किंवा संदर्भ",
            )}
            <input
              type="search"
              autoComplete="off"
              maxLength={40}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="P101 · CARD-P103"
            />
          </label>
          <div className="examples">
            {["P101", "CARD-P103", "0000000001", "P104", "P105", "P000"].map(
              (x) => (
                <button key={x} onClick={() => setQuery(x)}>
                  {x}
                </button>
              ),
            )}
          </div>
          <div aria-live="polite" className="stack">
            {q && (denied || !results.length) && (
              <p className="exception">
                {denied
                  ? blocked
                  : t(
                      "No match. Check details or use assisted registration.",
                      "कोई मिलान नहीं। विवरण जाँचें या पंजीकरण करें।",
                      "नोंद नाही. माहिती तपासा किंवा नोंदणी करा.",
                    )}
              </p>
            )}
            {results.length > 1 && (
              <strong>
                {t(
                  "Multiple matches. Verify the intended beneficiary.",
                  "कई मिलान। सही लाभार्थी जाँचें।",
                  "अनेक नोंदी. योग्य लाभार्थी तपासा.",
                )}
              </strong>
            )}
            {results.map((p) => (
              <div className="match bar" key={p.id}>
                <div>
                  <strong>
                    {p.name} · {p.id}
                  </strong>
                  <small>{links[p.link]}</small>
                </div>
                <button
                  className="secondary"
                  disabled={
                    offline || p.link === "conflict" || p.link === "pending"
                  }
                  onClick={() => choose(p)}
                >
                  <Icon name="user" size={16} />
                  {t("Select", "चुनें", "निवडा")}
                </button>
              </div>
            ))}
          </div>
          <small>
            {t(
              "Verify identity and booking authority in person. A phone, OTP, card or slip alone cannot prove ownership.",
              "पहचान और अधिकार सामने जाँचें। केवल फोन, OTP, कार्ड या पर्ची स्वामित्व का प्रमाण नहीं।",
              "प्रत्यक्ष ओळख व अधिकार तपासा. फक्त फोन, OTP, कार्ड किंवा पावती हा मालकीचा पुरावा नाही.",
            )}
          </small>
        </>
      )}
    </section>
  );
}

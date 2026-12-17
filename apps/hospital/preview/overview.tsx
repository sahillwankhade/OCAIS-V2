import { useAuthLanguage } from "@ocaise/apps-shared/auth-localization";
import { Icon } from "@ocaise/ui/src/icons";
import { words, type Role } from "../src/app/workspace";

// Each row represents one assigned queue in a frozen shift. No patient identities.
const owner = "Dr Neel";
export const solo = {
  name: "Neel Clinic",
  admin: owner,
  receptionist: owner,
  collector: true,
  doctors: [
    {
      id: "C01",
      name: owner,
      specialty: 0,
      cabin: 1,
      current: null,
      next: "001",
      waiting: 0,
      arrived: 0,
      completed: 0,
      minutes: 0,
      paused: false,
    },
  ],
};
export const facilities = {
  solo,
  a: {
    name: "Hospital A",
    admin: "Admin A",
    receptionist: "Desk A",
    collector: true,
    doctors: [
      {
        id: "A",
        name: "Dr A",
        specialty: 0,
        cabin: 3,
        current: "042",
        next: "043",
        waiting: 4,
        arrived: 3,
        completed: 12,
        minutes: 8,
        paused: false,
      },
      {
        id: "E",
        name: "Dr E",
        specialty: 1,
        cabin: 7,
        current: null,
        next: "018",
        waiting: 2,
        arrived: 2,
        completed: 9,
        minutes: 0,
        paused: true,
      },
      {
        id: "G",
        name: "Dr G",
        specialty: 2,
        cabin: 9,
        current: "024",
        next: "025",
        waiting: 3,
        arrived: 2,
        completed: 10,
        minutes: 6,
        paused: false,
      },
    ],
  },
  b: {
    name: "Clinic B",
    admin: "Admin B",
    receptionist: "Desk B",
    collector: false,
    doctors: [
      {
        id: "D",
        name: "Dr D",
        specialty: 3,
        cabin: 6,
        current: "012",
        next: "013",
        waiting: 2,
        arrived: 1,
        completed: 6,
        minutes: 5,
        paused: true,
      },
      {
        id: "B",
        name: "Dr B",
        specialty: 4,
        cabin: 4,
        current: "009",
        next: "010",
        waiting: 1,
        arrived: 1,
        completed: 4,
        minutes: 3,
        paused: false,
      },
    ],
  },
};
export type Facility = typeof facilities.a;
type OverviewDoctor = Facility["doctors"][number] & { today?: number };
export function Overview({
  role,
  facility,
  staff,
  collector,
  availability,
  held = 0,
  cashCount = 0,
  activity = 0,
}: {
  role: Role;
  facility: Facility;
  staff: string;
  collector: boolean;
  availability?: { open: boolean; label: string }[];
  held?: number;
  cashCount?: number;
  activity?: number;
}) {
  const { language } = useAuthLanguage(),
    say = words(language);
  const doctors = facility.doctors as OverviewDoctor[],
    own = doctors[0];
  const specialties = [
    say("General medicine", "सामान्य चिकित्सा", "सामान्य वैद्यक"),
    say("Dermatology", "त्वचा रोग", "त्वचारोग"),
    say("Ophthalmology", "नेत्र रोग", "नेत्र रोग"),
    say("Cardiology", "हृदय रोग", "हृदयरोग"),
    say("Pediatrics", "बाल रोग", "बालरोग"),
  ];
  const waiting = say("Waiting", "प्रतीक्षा में", "प्रतीक्षेत"),
    cabin = say("Cabin", "कक्ष", "कक्ष"),
    paused = say("Paused", "रुकी हुई", "थांबलेली");
  const doctor = role === "doctor",
    desk = role === "receptionist";
  const sum = (field: "waiting" | "completed" | "arrived" | "today") =>
    doctors.reduce((n, d) => n + (d[field] ?? 0), 0);
  const active = doctors.filter((d) => d.current).length;
  const accepting = doctors.filter(
    (d, i) => availability?.[i].open ?? !d.paused,
  ).length;
  const stats = doctor
    ? [
        [waiting, own.waiting],
        [
          say("Elapsed", "बीता समय", "झालेला वेळ"),
          own.minutes + say(" min", " मिनट", " मिनिटे"),
        ],
        [cabin, own.cabin],
        [say("Completed", "पूर्ण", "पूर्ण"), own.completed],
      ]
    : [
        [say("Today’s visits", "आज की मुलाकातें", "आजच्या भेटी"), sum("today")],
        [waiting, sum("waiting")],
        desk
          ? [
              say(
                "Checked in · waiting",
                "उपस्थित · प्रतीक्षा में",
                "उपस्थित · प्रतीक्षेत",
              ),
              sum("arrived"),
            ]
          : [say("In consultation", "परामर्श जारी", "तपासणी सुरू"), active],
        desk
          ? [
              say("Accepting bookings", "बुकिंग ले रहे हैं", "नोंदणी सुरू"),
              accepting + " / " + doctors.length,
            ]
          : [say("Completed", "पूर्ण", "पूर्ण"), sum("completed")],
      ];
  return (
    <>
      {doctor && (
        <div className="consult">
          <div>
            <strong>
              {staff} · {specialties[own.specialty]}
            </strong>
            <span>
              {say("Consultation in progress", "परामर्श जारी है", "तपासणी सुरू आहे")}
            </span>
          </div>
          <div>
            {say("Current token", "वर्तमान टोकन", "सध्याचा टोकन")}
            <b>{own.current}</b>
          </div>
          <div>
            {say("Next eligible", "अगला पात्र", "पुढील पात्र")}
            <b>{own.next}</b>
          </div>
        </div>
      )}
      {desk && (
        <div className="shortcuts">
          <a className="action primary" href="#booking">
            <Icon name="ticket" />
            {say("New booking", "नई बुकिंग", "नवीन नोंदणी")}
          </a>
          <a className="action secondary" href="#lookup">
            <Icon name="search" />
            {say("Patient lookup", "रोगी खोजें", "रुग्ण शोधा")}
          </a>
          <a className="action secondary" href="#arrival">
            <Icon name="user" />
            {say("Check in patient", "उपस्थिति दर्ज करें", "हजेरी नोंदवा")}
          </a>
          <a className="action secondary" href="#queue">
            <Icon name="pulse" />
            {say("View queue", "कतार देखें", "रांग पाहा")}
          </a>
          <a className="action secondary" href="#slips">
            <Icon name="receipt" />
            {say("Slips & receipts", "पर्ची और रसीद", "चिठ्ठ्या व पावत्या")}
          </a>
        </div>
      )}
      <dl className="metrics">
        {stats.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="shift">
        {doctor ? (
          <section className="panel stack">
            <h2>{say("Assigned queue", "निर्धारित कतार", "नेमलेली रांग")}</h2>
            <p className={own.paused ? "exception" : "accepting"}>
              {own.paused
                ? say(
                    "Calls paused. Hold the next token.",
                    "बुलावा रुका है। अगला टोकन रोकें।",
                    "पुकारा थांबला आहे. पुढील टोकन थांबवा.",
                  )
                : say(
                    "Calls open · No delay reported",
                    "बुलावा जारी · देरी नहीं",
                    "पुकारा सुरू · विलंब नाही",
                  )}
            </p>
            <p>
              {say(
                "A scan never ends the current consultation.",
                "स्कैन से वर्तमान परामर्श समाप्त नहीं होता।",
                "स्कॅनमुळे सध्याची तपासणी संपत नाही.",
              )}
            </p>
            <a className="action primary" href="#consultation">
              {say("Consultation console", "परामर्श कक्ष", "तपासणी कक्ष")}
              <Icon name="arrow" />
            </a>
          </section>
        ) : (
          <section className="panel stack">
            <h2>
              {say(
                "Doctor availability",
                "डॉक्टर की उपलब्धता",
                "डॉक्टरांची उपलब्धता",
              )}
            </h2>
            <table>
              <thead>
                <tr>
                  <th scope="col">{say("Doctor", "डॉक्टर", "डॉक्टर")}</th>
                  <th scope="col">{cabin}</th>
                  <th scope="col">{waiting}</th>
                  <th scope="col">{say("Bookings", "बुकिंग", "नोंदणी")}</th>
                </tr>
              </thead>
              <tbody>
                {doctors.map((d, i) => (
                  <tr key={d.name}>
                    <td>
                      <strong>{d.name}</strong>
                      <small>{specialties[d.specialty]}</small>
                    </td>
                    <td>
                      <span aria-hidden="true">{cabin}</span>
                      {d.cabin}
                    </td>
                    <td>
                      <span aria-hidden="true">{waiting}</span>
                      {d.waiting}
                    </td>
                    <td>
                      <span aria-hidden="true">
                        {say("Bookings", "बुकिंग", "नोंदणी")}
                      </span>
                      <b
                        className={
                          (availability?.[i].open ?? !d.paused)
                            ? "accepting"
                            : "paused"
                        }
                      >
                        {availability?.[i].label ??
                          (d.paused ? paused : say("Open", "खुली", "सुरू"))}
                      </b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
        <section className="panel stack">
          <h2>
            {doctor
              ? say("My shift", "मेरी पाली", "माझी पाळी")
              : say("Shift notes", "पाली की जानकारी", "पाळीची माहिती")}
          </h2>
          {!doctor &&
            doctors
              .filter((d) => d.paused)
              .map((d) => (
                <p className="exception" key={d.name}>
                  <Icon name="clock" size={18} />
                  {d.name} ·{" "}
                  {say("Bookings paused", "बुकिंग रुकी है", "नोंदणी थांबली आहे")}
                </p>
              ))}
          <strong>{staff} · 9:00 AM – 1:00 PM</strong>
          {doctor ? (
            <p>
              {say(
                "2 follow-ups due today",
                "आज 2 अगली मुलाकातें",
                "आज 2 पुढील भेटी",
              )}
            </p>
          ) : desk ? (
            <p>
              {say(
                "One queue for regular and paid visits. Payment never changes priority.",
                "सामान्य और सशुल्क मुलाकातों की एक कतार है। भुगतान से प्राथमिकता नहीं बदलती।",
                "सामान्य आणि सशुल्क भेटींसाठी एकच रांग आहे. शुल्काने प्राधान्य बदलत नाही.",
              )}
            </p>
          ) : (
            <>
              <p>
                {doctors.length}{" "}
                {say(
                  "doctors scheduled · 1 reception desk",
                  "डॉक्टर निर्धारित · 1 रिसेप्शन",
                  "डॉक्टर नियोजित · 1 स्वागत कक्ष",
                )}
              </p>
              <p className="accepting">
                {say(
                  "Setup complete · Cabins assigned",
                  "सेटअप पूर्ण · कक्ष आवंटित",
                  "मांडणी पूर्ण · कक्ष नेमले",
                )}
              </p>
            </>
          )}
          {desk && (
            <>
              <p>
                {say("In consultation", "परामर्श जारी", "तपासणी सुरू")}{" "}
                <b>{active}</b> · {say("Completed", "पूर्ण", "पूर्ण")}{" "}
                <b>{sum("completed")}</b> ·{" "}
                {say("On Hold", "होल्ड पर", "होल्डवर")} <b>{held}</b>
              </p>
              <a className="action secondary" href="#activity">
                {say("My activity", "मेरे कार्य", "माझे काम")} · {activity}
              </a>
            </>
          )}
          {collector && (
            <p className="fees">
              {say(
                "My authorized OCAIS cash fees",
                "मेरा अधिकृत OCAIS नकद शुल्क",
                "माझे अधिकृत OCAIS रोख शुल्क",
              )}
              <strong>
                {cashCount} × ₹20 = ₹{cashCount * 20}
              </strong>
            </p>
          )}
        </section>
      </div>
    </>
  );
}

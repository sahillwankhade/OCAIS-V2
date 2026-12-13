import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Brand,
  Navigation,
  Surface,
  Settings,
  Button,
  Dialog,
  Field,
  Form,
  Tabs,
  VisitOption,
  ActionLink,
  type Preferences,
} from "../src/components";
import {
  Queue,
  Records,
  Status,
  Feedback,
  type VisitStatus,
} from "../src/queue";
import { copy, formats, type Locale } from "../src/copy";
import "../src/styles.css";

const sections = {
  queue: "M3 5h5m4 0h9M3 12h5m4 0h6M3 19h5m4 0h3",
  records: "M5 3h14v18H5zM9 8h6m-6 4h6m-6 4h3",
  forms: "M13 5H4v15h15v-9M10 14l1-4 8-8 3 3-8 8z",
  states: "M3 4h18v13H9l-5 4v-4H3zM8 9h8m-8 4h5",
  display: "M2 4h20v13H2zM12 17v4m-5 0h10",
};
const visits: VisitStatus[] = [
  "consult",
  "arrived",
  "booked",
  "recalled",
  "delayed",
  "completed",
  "cancelled",
  "absent",
  "skipped",
  "paused",
];
function ExampleTable({ locale }: { locale: Locale }) {
  const t = copy(locale);
  const [filter, select] = useState("all");
  const [reverse, sort] = useState(false);
  const [page, go] = useState(0);
  const data = visits
    .map((state, i) => ({ state, i }))
    .filter((v) => filter === "all" || filter === v.state);
  if (reverse) data.reverse();
  const { time } = formats(locale, "Asia/Kolkata");
  return (
    <section id="records" className="stack">
      <div className="bar">
        <h2>{t.records}</h2>
        <label className="row filter">
          {t.status}
          <select
            name="status"
            value={filter}
            onChange={(e) => {
              select(e.target.value);
              go(0);
            }}
          >
            {["all" as const, ...visits].map((k) => (
              <option key={k} value={k}>
                {t[k]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Records
        caption={t.records + " · " + t.demo}
        columns={[
          {
            key: "token",
            label: t.token,
            sort: reverse ? "descending" : "ascending",
            onSort: () => {
              sort(!reverse);
              go(0);
            },
          },
          { key: "time", label: t.time },
          { key: "status", label: t.status },
        ]}
        rows={data.slice(page * 5, page * 5 + 5).map(({ state, i }) => ({
          id: String(i),
          cells: {
            token: <strong>A{42 + i}</strong>,
            time: (
              <span className="time">
                {time.format(Date.UTC(2026, 0, 1, 5, i * 10))}
              </span>
            ),
            status: <Status state={state} locale={locale} />,
          },
        }))}
      />
      <div className="bar">
        <Button kind="secondary" disabled={!page} onClick={() => go(page - 1)}>
          {t.previous}
        </Button>
        {page + 1} / {Math.ceil(data.length / 5)}
        <Button
          kind="secondary"
          disabled={(page + 1) * 5 >= data.length}
          onClick={() => go(page + 1)}
        >
          {t.forward}
        </Button>
      </div>
    </section>
  );
}
function ExampleForm({ locale }: { locale: Locale }) {
  const t = copy(locale);
  const [code, set] = useState("");
  const [checks, count] = useState(0);
  const [result, show] = useState<"invalid" | "valid" | null>(null);
  return (
    <section id="forms" className="stack">
      <h2>{t.forms}</h2>
      <Form
        failure={t.error}
        label={t.code}
        onSave={async () => {
          if (!/^[0-9०-९]{4}$/.test(code)) {
            show("invalid");
            return;
          }
          count((n) => n + 1);
          await new Promise((done) => setTimeout(done, 650));
          show("valid");
        }}
      >
        {(busy) => (
          <>
            <Field
              label={t.code}
              name="sampleCode"
              autoComplete="off"
              inputMode="numeric"
              value={code}
              readOnly={busy}
              onChange={(e) => {
                set(e.target.value);
                show(null);
              }}
              hint={t.hint}
              error={result === "invalid" ? t.invalid : ""}
            />
            <div className="row">
              <Button type="submit" busy={busy}>
                {t.check}
              </Button>
              <Dialog trigger={t.clear} title={t.confirm} close={t.close}>
                {(dismiss) => (
                  <Button
                    kind="danger"
                    disabled={busy}
                    onClick={() => {
                      set("");
                      show(null);
                      dismiss();
                    }}
                  >
                    {t.clear}
                  </Button>
                )}
              </Dialog>
            </div>
            <div role="status" data-checks={checks}>
              {busy ? t.loading : result === "valid" ? t.valid : ""}
            </div>
          </>
        )}
      </Form>
      <fieldset className="stack">
        <legend>{t.choice}</legend>
        <div className="segments">
          {[t.today, t.tomorrow].map((day, i) => (
            <label key={i} className="row">
              <input type="radio" name="day" defaultChecked={!i} />
              {day}
            </label>
          ))}
        </div>
        {(["available", "limited", "unavailable"] as const).map((a, i) => (
          <VisitOption
            key={a}
            locale={locale}
            availability={a}
            sponsored={i === 1}
            name="visit"
            defaultChecked={!i}
          >
            {t.cabin} {i + 1}
          </VisitOption>
        ))}
      </fieldset>
    </section>
  );
}
function Preview() {
  const [prefs, change] = useState<Preferences>({
    locale: "en",
    senior: false,
    low: false,
    scale: 100,
  });
  const { locale } = prefs,
    t = copy(locale);
  const [route, navigate] = useState(location.hash || "#queue");
  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = "OCAIS · " + t.sample;
  }, [locale, t.sample]);
  useEffect(() => {
    const panels = Array.from(document.querySelectorAll("main > section"));
    const update = () => {
      const atEnd =
        window.scrollY + innerHeight >=
        document.documentElement.scrollHeight - 1;
      const active = atEnd
        ? panels.at(-1)
        : panels
            .filter(
              (el) =>
                el.getBoundingClientRect().top <=
                Math.min(innerHeight / 3, 180),
            )
            .at(-1);
      navigate("#" + (active?.id ?? "queue"));
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  const projection = {
    locale,
    current: "A42",
    location: t.cabin + " 3",
    next: ["A43", "A44", "A45"],
    connection: "connected" as const,
  };
  return (
    <Surface prefs={prefs}>
      <header className="bar">
        <div className="row">
          <Brand />
          <small>{t.sample}</small>
        </div>
        <div className="row">
          {prefs.low && t.low}
          {prefs.senior && t.senior}
          <Dialog title={t.settings} trigger={t.settings} close={t.close}>
            {() => <Settings value={prefs} onChange={change} />}
          </Dialog>
        </div>
      </header>
      <div className="shell">
        <Navigation
          label={t.sample}
          items={(Object.keys(sections) as (keyof typeof sections)[]).map(
            (k) => ({
              href: "#" + k,
              label: t[k],
              icon: (
                <svg
                  data-decorative
                  aria-hidden="true"
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                >
                  <path d={sections[k]} />
                </svg>
              ),
            }),
          )}
          current={route}
        />
        <main>
          <section id="queue" className="stack">
            <div className="bar">
              <h1>{t.title}</h1>
              <small className="sample">{t.demo}</small>
            </div>
            <Queue {...projection} />
          </section>
          <ExampleTable locale={locale} />
          <ExampleForm locale={locale} />
          <section id="states" className="stack">
            <h2>{t.states}</h2>
            <Tabs
              label={t.states}
              items={[
                {
                  name: t.outdated,
                  body: <Queue {...projection} connection="stale" />,
                },
                {
                  name: t.disconnected,
                  body: <Queue {...projection} connection="offline" />,
                },
              ]}
            />
            {(
              ["empty", "loading", "error", "partial", "permission"] as const
            ).map((state) => (
              <Feedback key={state} state={state} locale={locale} />
            ))}
          </section>
          <section id="display" className="stack">
            <h2>{t.display}</h2>
            <Queue {...projection} display />
            <ActionLink kind="quiet" href="#queue">
              ↑ {t.queue}
            </ActionLink>
          </section>
        </main>
      </div>
    </Surface>
  );
}
createRoot(document.getElementById("root")!).render(<Preview />);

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
        <label className="row">
          {t.status}
          <select
            style={{ width: "auto" }}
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
        caption={t.demo}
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
        rows={data
          .slice(page * 5, page * 5 + 5)
          .map(({ state, i }) => ({
            id: String(i),
            cells: {
              token: <strong>A{42 + i}</strong>,
              time: time.format(Date.UTC(2026, 0, 1, 5, i * 10)),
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
    <section id="forms" className="stack patient">
      <h2>{t.forms}</h2>
      <Form
        failure={t.error}
        label={t.code}
        onSave={async () => {
          if (!/^[0-9]{4}$/.test(code)) {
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
    const update = () => navigate(location.hash || "#queue");
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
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
          items={(
            ["queue", "records", "forms", "states", "display"] as const
          ).map((k) => ({ href: "#" + k, label: t[k] }))}
          current={route}
        />
        <main>
          <section id="queue" className="stack">
            <div className="bar">
              <h1>{t.title}</h1>
              <small>{t.demo}</small>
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
                  name: t.queue,
                  body: <Queue {...projection} connection="stale" />,
                },
                {
                  name: t.offline,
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

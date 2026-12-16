"use client";
import {
  useId,
  useRef,
  useState,
  type ReactNode,
  type ComponentProps,
} from "react";
import { copy, languages, type Locale } from "./copy";

export function Brand() {
  return (
    <strong className="brand">
      <svg
        aria-hidden="true"
        viewBox="0 0 36 36"
        width="34"
        height="34"
        fill="none"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
      >
        <path d="M32 18a14 14 0 1 1-14-14v14h-6m6 0v6m0-6h6" />
        <circle cx="28" cy="7" r="3" stroke="none" fill="currentColor" />
      </svg>
      OCAIS
    </strong>
  );
}
export type Preferences = {
  locale: Locale;
  scale: 100 | 125 | 150;
  senior: boolean;
  low: boolean;
};
export function Settings({
  showLanguage = true,
  value,
  onChange,
}: {
  showLanguage?: boolean;
  value: Preferences;
  onChange: (p: Preferences) => void;
}) {
  const t = copy(value.locale);
  return (
    <div className="stack">
      {showLanguage && (
        <label>
          {t.language}
          <select
            name="language"
            value={value.locale}
            onChange={(e) =>
              onChange({ ...value, locale: e.target.value as Locale })
            }
          >
            {Object.entries(languages).map(([k, v]) => (
              <option key={k} lang={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      )}
      {!showLanguage ? (
        <fieldset className="reading-size">
          <legend>{t.scale}</legend>
          {([100, 125, 150] as const).map((scale) => (
            <label key={scale}>
              <input
                type="radio"
                name="scale"
                checked={value.scale === scale}
                value={scale}
                onChange={() => onChange({ ...value, scale })}
              />
              {scale}%
            </label>
          ))}
        </fieldset>
      ) : (
        <label>
          {t.scale}
          <select
            name="scale"
            value={value.scale}
            onChange={(e) =>
              onChange({
                ...value,
                scale: Number(e.target.value) as Preferences["scale"],
              })
            }
          >
            {[100, 125, 150].map((n) => (
              <option key={n} value={n}>
                {n}%
              </option>
            ))}
          </select>
        </label>
      )}
      {(["senior", "low"] as const).map((k) => (
        <label className="row" key={k}>
          <input
            type="checkbox"
            name={k}
            checked={value[k]}
            onChange={(e) => onChange({ ...value, [k]: e.target.checked })}
          />
          {t[k]}
        </label>
      ))}
    </div>
  );
}
export function Surface({
  prefs,
  children,
}: {
  prefs: Preferences;
  children: ReactNode;
}) {
  return (
    <div
      lang={prefs.locale}
      className="oc"
      data-low={prefs.low}
      data-senior={prefs.senior}
      style={{
        fontSize: Math.max(prefs.senior ? 125 : 100, prefs.scale) + "%",
      }}
    >
      {children}
    </div>
  );
}
export function Navigation({
  items,
  current,
  label,
}: {
  items: { href: string; label: string; icon?: ReactNode }[];
  current: string;
  label: string;
}) {
  return (
    <nav aria-label={label}>
      {items.map(({ href, label, icon }) => (
        <a
          key={href}
          href={href}
          aria-current={current === href ? "location" : undefined}
        >
          {icon}
          {label}
        </a>
      ))}
    </nav>
  );
}
type Kind = "primary" | "secondary" | "quiet" | "danger";
export function Button({
  kind = "primary",
  busy,
  disabled,
  children,
  ...props
}: ComponentProps<"button"> & { kind?: Kind; busy?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={kind}
      aria-busy={busy}
      disabled={busy || disabled}
    >
      {children}
    </button>
  );
}
export function ActionLink({
  kind = "primary",
  disabled,
  busy,
  href,
  onClick,
  ...props
}: ComponentProps<"a"> & { kind?: Kind; disabled?: boolean; busy?: boolean }) {
  return (
    <a
      {...props}
      href={disabled || busy ? undefined : href}
      role="link"
      aria-disabled={disabled || busy}
      aria-busy={busy}
      onClick={disabled || busy ? undefined : onClick}
      className={"action " + kind}
    />
  );
}
export function Select({
  label,
  children,
  ...props
}: ComponentProps<"select"> & { label: string }) {
  return (
    <label>
      {label}
      <select {...props}>{children}</select>
    </label>
  );
}
export function Field({
  label,
  hint,
  error,
  ...props
}: ComponentProps<"input"> & { label: string; hint?: string; error?: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <input
        {...props}
        id={id}
        aria-invalid={!!error}
        aria-describedby={id + "-note"}
      />
      <div id={id + "-note"}>
        <small>{hint}</small>
        {error && <div role="alert">{error}</div>}
      </div>
    </div>
  );
}
export function Form({
  onSave,
  children,
  label,
  failure,
}: {
  failure: string;
  label: string;
  onSave: (data: FormData) => Promise<void>;
  children: (busy: boolean) => ReactNode;
}) {
  const lock = useRef(false);
  const [failed, fail] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="stack"
      aria-label={label}
      aria-busy={busy}
      onSubmit={async (e) => {
        e.preventDefault();
        if (lock.current) return;
        lock.current = true;
        setBusy(true);
        fail(false);
        try {
          await onSave(new FormData(e.currentTarget));
        } catch {
          fail(true);
        } finally {
          lock.current = false;
          setBusy(false);
        }
      }}
    >
      {children(busy)}
      {failed && <div role="alert">{failure}</div>}
    </form>
  );
}
export function Dialog({
  trigger,
  title,
  close,
  children,
}: {
  trigger: string;
  title: string;
  close: string;
  children: (dismiss: () => void) => ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    id = useId();
  const dismiss = () => ref.current?.close();
  return (
    <>
      <Button
        kind="secondary"
        aria-haspopup="dialog"
        onClick={() => ref.current?.showModal()}
      >
        {trigger}
      </Button>
      <dialog ref={ref} aria-labelledby={id}>
        <div className="stack">
          <h2 id={id}>{title}</h2>
          {children(dismiss)}
          <Button kind="secondary" onClick={dismiss}>
            {close}
          </Button>
        </div>
      </dialog>
    </>
  );
}
export function Tabs({
  items,
  label,
}: {
  items: { name: string; body: ReactNode; disabled?: boolean }[];
  label: string;
}) {
  const id = useId();
  const [active, set] = useState(() => items.findIndex((i) => !i.disabled));
  const enabled = items.flatMap((item, i) => (item.disabled ? [] : [i]));
  return (
    <>
      <div role="tablist" aria-label={label} className="row">
        {items.map(({ name, disabled }, i) => (
          <button
            type="button"
            role="tab"
            key={i}
            id={id + i}
            aria-controls={id + "p" + i}
            disabled={disabled}
            aria-selected={active === i}
            tabIndex={active === i ? 0 : -1}
            onClick={() => set(i)}
            onKeyDown={(e) => {
              const n = enabled.length,
                j = enabled.indexOf(i);
              const index = (
                {
                  ArrowRight: (j + 1) % n,
                  ArrowLeft: (j + n - 1) % n,
                  Home: 0,
                  End: n - 1,
                } as Record<string, number>
              )[e.key];
              if (index === undefined) return;
              e.preventDefault();
              const next = enabled[index]!;
              set(next);
              document.getElementById(id + next)?.focus();
            }}
          >
            {name}
          </button>
        ))}
      </div>
      {items.map(({ body }, i) => (
        <div
          key={i}
          role="tabpanel"
          id={id + "p" + i}
          tabIndex={0}
          aria-labelledby={id + i}
          hidden={active !== i}
        >
          {body}
        </div>
      ))}
    </>
  );
}
export function VisitOption({
  name,
  availability,
  sponsored,
  locale,
  children,
  ...props
}: Omit<ComponentProps<"input">, "type"> & {
  availability: "available" | "limited" | "unavailable";
  sponsored?: boolean;
  locale: Locale;
}) {
  const t = copy(locale);
  return (
    <label className="row option">
      <input
        {...props}
        name={name}
        type="radio"
        disabled={props.disabled || availability === "unavailable"}
      />
      <strong>{children}</strong>
      {t[availability]}
      {sponsored && <small>{t.sponsored}</small>}
    </label>
  );
}

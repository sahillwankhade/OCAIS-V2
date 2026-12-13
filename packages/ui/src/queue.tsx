import { copy, type Locale } from "./copy";
const tones = {
  booked: "info",
  arrived: "success",
  consult: "primary",
  completed: "success",
  cancelled: "danger",
  absent: "warning",
  skipped: "warning",
  delayed: "warning",
  paused: "warning",
  offline: "danger",
  stale: "warning",
  recalled: "info",
};
export type VisitStatus = keyof typeof tones;
export function Status({
  state,
  locale,
}: {
  state: VisitStatus;
  locale: Locale;
}) {
  return (
    <span className="badge" style={{ color: "var(--" + tones[state] + ")" }}>
      {copy(locale)[state]}
    </span>
  );
}
export function Feedback({
  state,
  locale,
}: {
  state:
    | "loading"
    | "empty"
    | "error"
    | "offline"
    | "stale"
    | "partial"
    | "permission";
  locale: Locale;
}) {
  return (
    <div className="notice" role={state === "error" ? "alert" : "status"}>
      {copy(locale)[state]}
    </div>
  );
}
export function Steps({
  labels,
  current,
}: {
  labels: string[];
  current: number;
}) {
  return (
    <ol className="path">
      {labels.map((label, i) => (
        <li key={i} aria-current={current === i ? "step" : undefined}>
          {label}
        </li>
      ))}
    </ol>
  );
}
export function Queue({
  locale,
  current,
  next,
  location,
  connection,
  display = false,
}: {
  locale: Locale;
  current: string;
  next: string[];
  location: string;
  connection: "connected" | "stale" | "offline";
  display?: boolean;
}) {
  const t = copy(locale);
  return (
    <div className={display ? "screen" : ""}>
      {display && <strong>OCAIS</strong>}
      {connection !== "connected" && (
        <Feedback state={connection} locale={locale} />
      )}
      <div className="projection" role="status" aria-atomic="true">
        <div>
          {t.current}
          <b className="number">{current}</b>
          {location}
        </div>
        <div>
          {t.next}
          <ol aria-label={t.position} className="path">
            {next.map((token) => (
              <li key={token}>{token}</li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
export function Records({
  columns,
  rows,
  caption,
}: {
  caption: string;
  columns: {
    key: string;
    label: string;
    sort?: "ascending" | "descending" | "none";
    onSort?: () => void;
  }[];
  rows: { id: string; cells: Record<string, React.ReactNode> }[];
}) {
  return (
    <table>
      <caption>{caption}</caption>
      <thead>
        <tr>
          {columns.map((c) => (
            <th scope="col" key={c.key} aria-sort={c.sort}>
              {c.onSort ? (
                <button type="button" className="quiet" onClick={c.onSort}>
                  {c.label}{" "}
                  {c.sort === "ascending"
                    ? "↑"
                    : c.sort === "descending"
                      ? "↓"
                      : "↕"}
                </button>
              ) : (
                c.label
              )}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id}>
            {columns.map((c) => (
              <td key={c.key}>
                <span aria-hidden="true">{c.label}</span>
                {row.cells[c.key]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

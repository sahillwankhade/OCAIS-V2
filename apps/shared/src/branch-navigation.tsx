export const steps = [
  "Identity",
  "Contact",
  "Representative",
  "Evidence",
  "Profile",
  "Administrator",
  "Review",
];

export function BranchSearch({
  label,
  query,
  change,
}: {
  label: string;
  query: string;
  change: (value: string) => void;
}) {
  return (
    <label>
      {label}
      <input value={query} onChange={(event) => change(event.target.value)} />
    </label>
  );
}

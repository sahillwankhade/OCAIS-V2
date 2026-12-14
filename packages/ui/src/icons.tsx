const strokes = {
  eye: "M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  tooth: "M12 5C4 0 2 7 5 12c1 2 1 9 4 9l3-7 3 7c3 0 3-7 4-9 3-5 1-12-7-7Z",
  bone: "M5 14a3 3 0 1 0 0 6 3 3 0 1 0 6-1l8-8a3 3 0 1 0 1-6 3 3 0 1 0-6 0Z",
  ear: "M5 10a7 7 0 1 1 12 5c-2 2-1 6-6 6a4 4 0 0 1-4-4m2-7a3 3 0 1 1 5 2l-2 3",
  skin: "M3 8q4-4 9 0t9 0M3 13q4-4 9 0t9 0M3 18q4-4 9 0t9 0",

  home: "M3 10 12 3l9 7v11h-6v-7H9v7H3z",
  search: "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5",
  pulse: "M2 12h5l3-9 4 18 3-9h5",
  calendar:
    "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM8 3v4m8-4v4M3 10h18m-13 5 2.5 2.5L16 13",
  user: "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1",
  hospital:
    "M2 21h20M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16M10 21v-6h4v6M12 6v6m-3-3h6",
  doctor:
    "M6 3H3v5a5 5 0 0 0 10 0V3h-3M8 13v2a6 6 0 0 0 12 0v-3m2-2a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  back: "M20 12H4m7 7-7-7 7-7",
  chevron: "m9 6 6 6-6 6",
  pin: "M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  heart: "M12 21 4 13C-2 6 7 0 12 6c5-6 14 0 8 7Z",
  ticket: "M2 5h20v4a3 3 0 0 0 0 6v4H2v-4a3 3 0 0 0 0-6ZM15 6v1m0 4v2m0 4v1",
  shield: "M12 2 3 6v5q0 7 9 11 9-4 9-11V6ZM8 12l3 3 5-6",
  bell: "M4 17h16l-2-4V9a6 6 0 0 0-12 0v4ZM10 20q2 3 4 0",
  card: "M2 5h20v14H2Zm9 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm-6 6q4-4 8 0m2-6h4m-4 4h3",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 5 2.2q-2 1-2 2.8m0 3v.1",
  family:
    "M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 7m2 4q4 1 4 6",
  receipt: "M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2zM9 10h6m-6 4h4",
  menu: "M3 6h18M3 12h18M3 18h18",
  close: "M5 5l14 14M5 19 19 5",
  language: "M2 5h12M8 2v3m4 0Q11 14 3 17m2-9q1 4 6 7m1 6 5-12 5 12m-8-4h6",
  settings:
    "M3 7h5m4 0h9M3 17h9m4 0h5M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM16 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
  access: "M14 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM3 8l9 2 9-2m-9 2v4m-5 8 5-8 5 8",
  down: "m6 9 6 6 6-6",
};

export type SymbolName = keyof typeof strokes;
export function Icon({ name, size = 20 }: { name: SymbolName; size?: number }) {
  return (
    <svg
      className="patient-icon"
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={1.8}
    >
      <path d={strokes[name]} />
    </svg>
  );
}

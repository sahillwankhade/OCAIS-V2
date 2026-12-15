// Demand counts appointments and live unfulfilled places, never payment attempts.
export function admission(
  limit: number,
  reserve: number,
  demand: number,
  online: number,
  restriction = "open",
) {
  const left = Math.max(0, limit - demand);
  const onlineLeft = Math.max(
    0,
    Math.min(left, limit - Math.ceil((limit * reserve) / 100) - online),
  );
  const booking = restriction !== "open" ? restriction : left ? "open" : "full";
  return {
    left,
    onlineLeft,
    booking,
    onlineBooking: booking === "open" && !onlineLeft ? "protected" : booking,
  };
}
export function waitingRange(
  ahead: number,
  duration: number,
  elapsed: number | null,
  delay: number | null,
) {
  if (delay === null) return null;
  const lower =
    delay +
    ahead * duration +
    (elapsed === null ? 0 : Math.max(0, duration - elapsed));
  return [lower, lower + 15] as const;
}

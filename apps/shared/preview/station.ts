export type Portal = "scan" | "display";
export const channels = ["A", "E", "G"] as const;
export type Channel = (typeof channels)[number];
export function station(portal: Portal, now = Date.now()) {
  return {
    portal,
    hospital: "Hospital A",
    name: portal === "scan" ? "Arrival 01" : "Board 01",
    location: portal === "scan" ? "Front desk" : "Main hall",
    status: "active",
    expires: now + 8 * 3600000,
    connection: "online",
    synced: now,
    revision: 0,
    leases: (portal === "scan" ? ["A"] : channels).map((assignment) => ({
      assignment,
      portal,
      hospital: "Hospital A",
      expires: now + 8 * 3600000,
      active: true,
    })),
  };
}
export type Station = ReturnType<typeof station>;
export function permitted(
  s: Station,
  portal: Portal,
  hospital: string,
  assignment: string,
  now = Date.now(),
) {
  return (
    s.portal === portal &&
    s.hospital === hospital &&
    s.status === "active" &&
    now < s.expires &&
    s.connection === "online" &&
    s.leases.some(
      (l) =>
        l.active &&
        l.portal === portal &&
        l.hospital === hospital &&
        l.assignment === assignment &&
        now < l.expires,
    )
  );
}
export function change(s: Station, action: string, now = Date.now()): Station {
  if (s.status !== "active") return s;
  if (now >= s.expires)
    return { ...s, status: "expired", revision: s.revision + 1 };
  const next = { ...s, revision: s.revision + 1 };
  if (action === "expired" || action === "revoked")
    return {
      ...next,
      status: action,
      expires: action === "expired" ? now : s.expires,
    };
  if (action === "online") return { ...next, connection: action, synced: now };
  return { ...next, connection: action };
}
export const time = (value: number) =>
  new Date(value)
    .toLocaleTimeString("en-IN", {
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    })
    .toUpperCase() + " IST";

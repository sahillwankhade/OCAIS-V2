type StaffLiveFrame = { kind: 'unavailable' | 'reconnect' | 'changed' } |
  { kind: 'snapshot'; sequence: number; freshFor: number };

export function readStaffLiveFrame(line: string, context: string, lastSequence: number, now: number): StaffLiveFrame | null {
  const frame = JSON.parse(line) as {
    type?: unknown; sequence?: number; checkedAt?: number; data?: { context?: string; expiresAt?: number };
  } | null;
  if (frame?.type === 'unavailable' || frame?.type === 'reconnect') return { kind: frame.type };
  if (frame?.type !== 'snapshot') return null;
  const { sequence, checkedAt, data } = frame;
  if (typeof sequence !== 'number' || !Number.isSafeInteger(sequence) || sequence <= lastSequence ||
      typeof checkedAt !== 'number' || !Number.isFinite(checkedAt) ||
      typeof data?.expiresAt !== 'number' || !Number.isFinite(data.expiresAt)) return null;
  const age = now - checkedAt;
  if (age >= 6000 || age < -5000 || data.expiresAt <= now) return null;
  if (data.context !== context) return { kind: 'changed' as const };
  return { kind: 'snapshot' as const, sequence,
    freshFor: Math.min(6000 - Math.max(0, age), data.expiresAt - now) };
}

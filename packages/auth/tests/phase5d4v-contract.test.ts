import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { normalizePhone } from '../src/portal-security';

// Test models only: no network, credentials, provider configuration or production entry points.
type Channel = 'whatsapp' | 'sms';
type Binding = Readonly<{
  caseId: string;
  patientId: string;
  subject: string;
  destination: string;
  evidence: number;
  credential: number;
  action: 'replace_contact' | 'replace_contact_and_factor';
}>;

const caseA: Binding = {
  caseId: 'case-a', patientId: 'patient-a', subject: 'native-a', destination: '+15550100124',
  evidence: 1, credential: 1, action: 'replace_contact',
};

function sameBinding(left: Binding, right: Binding) {
  return left.caseId === right.caseId && left.patientId === right.patientId &&
    left.subject === right.subject && left.destination === right.destination &&
    left.evidence === right.evidence && left.credential === right.credential && left.action === right.action;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(accept => { resolve = accept; });
  return { promise, resolve };
}

function successValue(reply: unknown) {
  if (reply && typeof reply === 'object' && 'type' in reply && reply.type === 'success' &&
      'message' in reply && typeof reply.message === 'string' && reply.message) return reply.message;
  return null;
}

function widgetFixture() {
  const issued = new Set<string>();
  const provider = {
    issue: vi.fn(async (_destination: string, _channel: Channel): Promise<unknown> =>
      ({ type: 'success', message: randomUUID() })),
    verify: vi.fn(async (_request: string, otp: string): Promise<unknown> =>
      otp === '456789' ? { type: 'success', message: 'synthetic-widget-proof' } : { type: 'error', code: 705 }),
    identifier: vi.fn(async (_token: string): Promise<unknown> =>
      ({ type: 'success', message: '15550100124' })),
  };
  let current = caseA;
  let tick = 0;
  let deliveries = 0;
  let attempts = 0;
  let consumed = false;
  let inFlight = false;
  let challenge: { handle: string; request: string; binding: Binding; expiry: number } | null = null;
  let proof: { handle: string; binding: Binding; expiry: number } | null = null;
  return {
    provider,
    clock: (time: number) => { tick = time; },
    revise: (changes: Partial<Binding>) => { current = { ...current, ...changes }; },
    async issue(binding: Binding, channel: Channel = 'whatsapp') {
      if (!sameBinding(binding, current) || consumed || tick >= 30 || deliveries >= 4 || attempts >= 5 || inFlight ||
          (channel === 'sms' && deliveries === 0)) return null;
      inFlight = true;
      deliveries++;
      const expiry = Math.min(tick + 10, 30);
      challenge = null;
      proof = null;
      try {
        const request = successValue(await provider.issue(binding.destination, channel));
        if (!request || issued.has(request)) return null;
        issued.add(request);
        if (!sameBinding(binding, current) || tick >= expiry) return null;
        challenge = { handle: randomUUID(), request, binding, expiry };
        return challenge.handle;
      } catch {
        return null;
      } finally {
        inFlight = false;
      }
    },
    async verify(binding: Binding, handle: string, otp: string) {
      const active = challenge;
      if (!active || active.handle !== handle || active.expiry <= tick || attempts >= 5 || inFlight ||
          !sameBinding(active.binding, binding) || !sameBinding(binding, current)) return null;
      attempts++;
      inFlight = true;
      challenge = null;
      try {
        const reply = await provider.verify(active.request, otp);
        if (reply && typeof reply === 'object' && 'type' in reply && reply.type === 'error' &&
            'code' in reply && reply.code === 705) {
          if (sameBinding(binding, current) && tick < active.expiry) challenge = active;
          return null;
        }
        const token = successValue(reply);
        if (!token) return null;
        const identifier = successValue(await provider.identifier(token));
        if (!identifier || normalizePhone('+' + identifier.replace(/^\+/u, '')) !== binding.destination ||
            active.expiry <= tick || !sameBinding(binding, current)) return null;
        proof = { handle: randomUUID(), binding, expiry: active.expiry };
        return proof.handle;
      } catch {
        return null;
      } finally {
        inFlight = false;
      }
    },
    consume(binding: Binding, receipt: string) {
      if (!proof || proof.handle !== receipt || proof.expiry <= tick ||
          !sameBinding(binding, proof.binding) || !sameBinding(binding, current)) return false;
      proof = null;
      consumed = true;
      return true;
    },
  };
}

function deliveryFixture() {
  const contact = caseA.destination;
  const deliver = vi.fn(async (_message: { contact: string; channel: Channel; otp: string }): Promise<boolean> => true);
  // Represent the independent native issuer, not a service that MSG91 supplies.
  const issueNative = vi.fn((generation: number) => String(100000 + generation));
  const verifyNative = vi.fn((expected: string, supplied: string) => expected === supplied);
  let tick = 0;
  let sends = 0;
  let attempts = 0;
  let resendAt = 0;
  let sending = false;
  let active: { otp: string; expiry: number } | null = null;
  return {
    deliver, issueNative, verifyNative,
    clock: (time: number) => { tick = time; },
    async request(number: string, wantsSms = false) {
      if (number === contact && sends < 4 && attempts < 8 && tick >= resendAt && !sending && (!wantsSms || sends > 0)) {
        sending = true;
        const otp = issueNative(++sends);
        resendAt = tick + 2;
        const expiry = tick + 5;
        active = null;
        try {
          if (await deliver({ contact, channel: wantsSms ? 'sms' : 'whatsapp', otp }) && tick < expiry) {
            active = { otp, expiry };
          }
        } catch {
          // Unknown delivery outcome must not open an application session.
        } finally {
          sending = false;
        }
      }
      return { accepted: true };
    },
    verify(number: string, supplied: string) {
      if (number !== contact || !active || active.expiry <= tick || attempts >= 8) return null;
      attempts++;
      if (!verifyNative(active.otp, supplied)) return null;
      active = null;
      return 'mfa'; // This fixture represents an enrolled patient; OTP alone cannot finish sign-in.
    },
  };
}

describe('5D.4V synthetic ordinary OTP delivery contract', () => {
  it('delivers the exact native OTP to the intended WhatsApp account, without granting access', async () => {
    const login = deliveryFixture();
    expect(await login.request('+15550100123')).toEqual({ accepted: true });
    expect(await login.request(caseA.destination, true)).toEqual({ accepted: true });
    expect(login.deliver).not.toHaveBeenCalled();
    expect(await login.request(caseA.destination)).toEqual({ accepted: true });
    expect(login.deliver.mock.calls).toEqual([[{ contact: caseA.destination, channel: 'whatsapp', otp: '100001' }]]);
    expect(login.verifyNative).not.toHaveBeenCalled();
    expect(login.verify('+15550100123', '100001')).toBeNull();
    expect(login.verify(caseA.destination, '100001')).toBe('mfa');
    expect(login.verify(caseA.destination, '100001')).toBeNull();
    login.clock(2);
    await login.request(caseA.destination, true);
    expect(login.deliver).toHaveBeenLastCalledWith({ contact: caseA.destination, channel: 'sms', otp: '100002' });
    expect(login.verify(caseA.destination, '100002')).toBe('mfa');
  });

  it('requires explicit SMS fallback and shares the cooldown and verification budget across channels', async () => {
    const login = deliveryFixture();
    await login.request(caseA.destination);
    await login.request(caseA.destination, true);
    expect(login.deliver).toHaveBeenCalledTimes(1);
    for (let attempt = 0; attempt < 7; attempt++) expect(login.verify(caseA.destination, '000000')).toBeNull();
    login.clock(2);
    await login.request(caseA.destination, true);
    expect(login.deliver.mock.calls.map(([message]) => message.channel)).toEqual(['whatsapp', 'sms']);
    expect(login.verify(caseA.destination, '100001')).toBeNull(); // Superseded; still uses the shared eighth attempt.
    expect(login.verify(caseA.destination, '100002')).toBeNull();
    login.clock(4);
    await login.request(caseA.destination);
    expect(login.deliver).toHaveBeenCalledTimes(2);
  });

  it('does not fork an in-flight send, exceed the request limit or accept an expired challenge', async () => {
    const login = deliveryFixture();
    const first = deferred<boolean>();
    login.deliver.mockReturnValueOnce(first.promise);
    const primary = login.request(caseA.destination);
    login.clock(2);
    await login.request(caseA.destination, true);
    expect(login.deliver).toHaveBeenCalledTimes(1);
    first.resolve(true);
    await primary;
    for (const tick of [4, 6, 8, 10]) {
      login.clock(tick);
      await login.request(caseA.destination, true);
    }
    expect(login.issueNative).toHaveBeenCalledTimes(4);
    login.clock(13);
    expect(login.verify(caseA.destination, '100004')).toBeNull();
  });

  it('gives the same neutral acknowledgement on delivery failure and never auto-sends SMS', async () => {
    const login = deliveryFixture();
    login.deliver.mockRejectedValueOnce(new Error('synthetic transport timeout'));
    expect(await login.request(caseA.destination)).toEqual(await login.request('+15550100123'));
    expect(login.deliver).toHaveBeenCalledTimes(1);
    expect(login.verify(caseA.destination, '100001')).toBeNull();
    expect(login.verifyNative).not.toHaveBeenCalled();
  });
});

describe('5D.4V synthetic replacement-contact contract', () => {
  it.each([
    { caseId: 'case-b' }, { patientId: 'patient-b' }, { subject: 'native-b' }, { destination: '+15550100123' },
    { action: 'replace_contact_and_factor' },
  ] satisfies Partial<Binding>[])('does not issue, verify or spend proof for a different binding (%j)', async change => {
    const check = widgetFixture();
    const other = { ...caseA, ...change };
    expect(await check.issue(other)).toBeNull();
    const challenge = (await check.issue(caseA))!;
    expect(await check.verify(other, challenge, '456789')).toBeNull();
    expect(check.provider.verify).not.toHaveBeenCalled();
    const proof = (await check.verify(caseA, challenge, '456789'))!;
    expect(check.consume(other, proof)).toBe(false);
    expect(check.consume(caseA, proof)).toBe(true);
    expect(check.consume(caseA, proof)).toBe(false);
    expect(await check.issue(caseA)).toBeNull();
    expect(await check.verify(caseA, challenge, '456789')).toBeNull();
  });

  it('invalidates both outstanding challenges and verified proofs on relevant revisions', async () => {
    const check = widgetFixture();
    const original = (await check.issue(caseA))!;
    check.revise({ evidence: 2 });
    const revised = { ...caseA, evidence: 2 };
    expect(await check.verify(caseA, original, '456789')).toBeNull();
    const pending = (await check.issue(revised))!;
    const proof = (await check.verify(revised, pending, '456789'))!;
    check.revise({ credential: 2 });
    expect(check.consume(revised, proof)).toBe(false);
    expect(check.consume({ ...revised, credential: 2 }, proof)).toBe(false);
  });

  it('only admits one concurrent attempt and rechecks authority after an in-flight response', async () => {
    const check = widgetFixture();
    const challenge = (await check.issue(caseA))!;
    const response = deferred<unknown>();
    check.provider.verify.mockReturnValueOnce(response.promise);
    const first = check.verify(caseA, challenge, '456789');
    expect(await check.verify(caseA, challenge, '456789')).toBeNull();
    expect(await check.issue(caseA, 'sms')).toBeNull();
    expect(check.provider.verify).toHaveBeenCalledTimes(1);
    check.revise({ credential: 2 });
    response.resolve({ type: 'success', message: 'synthetic-widget-proof' });
    expect(await first).toBeNull();
    const revised = { ...caseA, credential: 2 };
    const fresh = (await check.issue(revised))!;
    const receipts = await Promise.all([check.verify(revised, fresh, '456789'), check.verify(revised, fresh, '456789')]);
    const winners = receipts.filter(value => value !== null);
    expect(winners).toHaveLength(1);
    const receipt = winners[0]!;
    const spends = await Promise.all([1, 2].map(async () => check.consume(revised, receipt)));
    expect(spends).toEqual([true, false]);
  });

  it('bounds reissues and attempts cumulatively, and rejects superseded or expired bindings', async () => {
    const check = widgetFixture();
    const expired = (await check.issue(caseA))!;
    check.clock(10);
    expect(await check.verify(caseA, expired, '456789')).toBeNull();
    const second = (await check.issue(caseA, 'sms'))!;
    for (let attempt = 0; attempt < 3; attempt++) expect(await check.verify(caseA, second, '000000')).toBeNull();
    const third = (await check.issue(caseA))!;
    expect(await check.verify(caseA, second, '456789')).toBeNull();
    const last = (await check.issue(caseA, 'sms'))!;
    expect(last).not.toBe(third);
    expect(await check.issue(caseA)).toBeNull();
    for (let attempt = 0; attempt < 2; attempt++) expect(await check.verify(caseA, last, '000000')).toBeNull();
    expect(await check.verify(caseA, last, '456789')).toBeNull();
    expect(check.provider.verify).toHaveBeenCalledTimes(5);
    expect(check.provider.issue).toHaveBeenCalledTimes(4);
  });

  it('does not reset a deadline when delivery returns late', async () => {
    const check = widgetFixture();
    const response = deferred<unknown>();
    check.provider.issue.mockReturnValueOnce(response.promise);
    const attempt = check.issue(caseA);
    check.clock(10);
    response.resolve({ type: 'success', message: 'late-request' });
    expect(await attempt).toBeNull();
    check.clock(30);
    expect(await check.issue(caseA, 'sms')).toBeNull();
    expect(check.provider.issue).toHaveBeenCalledTimes(1);
  });

  it('does not extend a contact proof past its original expiry', async () => {
    const check = widgetFixture();
    const challenge = (await check.issue(caseA))!;
    check.clock(9);
    const proof = (await check.verify(caseA, challenge, '456789'))!;
    check.clock(10);
    expect(check.consume(caseA, proof)).toBe(false);
  });

  it('rejects duplicate request IDs and ambiguous provider outcomes rather than replaying them', async () => {
    const check = widgetFixture();
    check.provider.issue.mockResolvedValueOnce({ type: 'success', message: 'original-request' });
    const first = (await check.issue(caseA))!;
    check.provider.issue.mockResolvedValueOnce({ type: 'success', message: 'original-request' });
    expect(await check.issue(caseA, 'sms')).toBeNull();
    expect(await check.verify(caseA, first, '456789')).toBeNull();
    const timedOut = (await check.issue(caseA))!;
    check.provider.verify.mockRejectedValueOnce(new Error('synthetic verification timeout'));
    expect(await check.verify(caseA, timedOut, '456789')).toBeNull();
    expect(await check.verify(caseA, timedOut, '456789')).toBeNull();
    const unknown = (await check.issue(caseA))!;
    check.provider.identifier.mockResolvedValueOnce({ type: 'error', code: 702 });
    expect(await check.verify(caseA, unknown, '456789')).toBeNull();
    expect(await check.verify(caseA, unknown, '456789')).toBeNull();
  });

  it.each([
    { type: 'success', message: '15550100123' },
    { type: 'success', message: 'unexpected@example.invalid' },
    { type: 'success' },
  ])('denies wrong or malformed verified identifiers (%j)', async reply => {
    const check = widgetFixture();
    check.provider.identifier.mockResolvedValueOnce(reply);
    const challenge = (await check.issue(caseA))!;
    expect(await check.verify(caseA, challenge, '456789')).toBeNull();
    expect(check.consume(caseA, 'synthetic-widget-proof')).toBe(false);
  });
});

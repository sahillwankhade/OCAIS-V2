import { randomBytes, randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { createPatientPortal } from '../src/patient-portal';
import { createAuthService } from '../src/service';
import { hashToken } from '../src/sessions';
import { sealEnvelope } from '../src/token-storage';

const issuer = 'http://127.0.0.1:54321/auth/v1';
const actionClasses = [
  'auth_success', 'auth_failure', 'mfa_challenge', 'mfa_success', 'mfa_failure',
  'session_created', 'session_revoked', 'credential_rotated', 'account_deactivated', 'suspicious_attempt',
] as const;
const roleClasses = ['patient', 'doctor', 'receptionist', 'admin', 'superadmin', 'station', 'unknown'] as const;

function accessToken(subject: string, sessionId: string) {
  const payload = {
    iss: issuer, aud: 'authenticated', role: 'authenticated', sub: subject, session_id: sessionId,
    exp: Math.floor(Date.now() / 1000) + 300, aal: 'aal1', phone: '15550100123',
  };
  return ['e30', Buffer.from(JSON.stringify(payload)).toString('base64url'), 'synthetic'].join('.');
}

function patientHarness(profileResult: boolean | null, profileError: unknown = null) {
  const subject = randomUUID();
  const sessionId = randomUUID();
  const token = randomBytes(32).toString('base64url');
  const hash = hashToken(token)!;
  const key = randomBytes(32);
  const access = accessToken(subject, sessionId);
  const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
    if (name === 'create_patient_mfa_challenge') return { data: false, error: null };
    if (name === 'patient_profile_exists_for_subject') {
      return { data: profileResult, error: profileError };
    }
    if (name === 'complete_patient_onboarding') {
      return { data: new Date(Date.now() + 60_000).toISOString(), error: null };
    }
    throw new Error('Unexpected RPC: ' + name + ' ' + JSON.stringify(args));
  });
  const service = {
    rpc,
    from(name: string) {
      if (name !== 'auth_patient_pending') throw new Error('Unexpected direct table access: ' + name);
      return {
        select: () => ({
          eq: () => ({
            gt: () => ({
              maybeSingle: async () => ({ data: {
                auth_user_id: subject,
                auth_session_id: sessionId,
                encrypted_state: sealEnvelope(
                  { accessToken: access, refreshToken: 'synthetic-refresh' },
                  'patient-pending:' + hash,
                  'v1',
                  key,
                ),
                expires_at: new Date(Date.now() + 60_000).toISOString(),
              }, error: null }),
            }),
          }),
        }),
      };
    },
    auth: {
      admin: {
        mfa: {
          listFactors: async () => ({ data: { factors: [] }, error: null }),
        },
      },
    },
  };
  const authClient = {
    auth: {
      getUser: async () => ({ data: { user: { id: subject, phone: '15550100123' } }, error: null }),
    },
  };
  const portal = createPatientPortal({
    service: service as never,
    createAuthClient: () => authClient as never,
    issuer,
    rateLimitKey: randomBytes(32),
    keyId: 'v1',
    keys: { v1: key },
  }, {
    pack: () => sealEnvelope(
      { accessToken: access, refreshToken: 'synthetic-refresh' },
      'patient:' + hash,
      'v1',
      key,
    ),
  } as never, randomBytes(32));
  return { portal, token, subject, rpc };
}

describe('restricted patient profile existence RPC', () => {
  it('uses only the verified subject and distinguishes existing, first-time and malformed responses', async () => {
    const existing = patientHarness(true);
    expect(await existing.portal.complete(existing.token)).toMatchObject({ next: 'dashboard' });
    expect(existing.rpc).toHaveBeenCalledWith('patient_profile_exists_for_subject', {
      p_subject: existing.subject,
    });

    const firstTime = patientHarness(false);
    expect(await firstTime.portal.complete(firstTime.token)).toEqual({ next: 'profile' });

    const malformed = patientHarness(null);
    expect(await malformed.portal.complete(malformed.token)).toBeNull();

    const unavailable = patientHarness(true, { code: '42501' });
    expect(await unavailable.portal.complete(unavailable.token)).toBeNull();
  });
});

describe('restricted authentication audit RPC', () => {
  function auditHarness(error: unknown = null) {
    const rpc = vi.fn(async () => ({ data: null, error }));
    const service = createAuthService({
      service: { rpc, from: () => { throw new Error('Unexpected direct audit table access'); } } as never,
      createAuthClient: () => ({}) as never,
      issuer,
      rateLimitKey: randomBytes(32),
      totpKeys: {},
    });
    return { service, rpc };
  }

  it('forwards every existing action and role class through normalized fields only', async () => {
    const { service, rpc } = auditHarness();
    for (const action of actionClasses) {
      for (const role of roleClasses) {
        const requestId = randomUUID();
        const actorId = randomUUID();
        const hospitalId = randomUUID();
        await service.recordAudit({
          action, role, requestId, actorId, hospitalId,
          metadata: { shouldNotReachDatabase: true },
        } as never);
        expect(rpc).toHaveBeenLastCalledWith('record_authentication_audit_event', {
          p_action: action,
          p_role: role,
          p_request_id: requestId,
          p_actor_id: actorId,
          p_hospital_id: hospitalId,
        });
      }
    }
  });

  it('preserves optional actor and hospital values as absent arguments', async () => {
    const { service, rpc } = auditHarness();
    const requestId = randomUUID();
    await service.recordAudit({ action: 'auth_failure', role: 'unknown', requestId });
    expect(rpc).toHaveBeenCalledWith('record_authentication_audit_event', {
      p_action: 'auth_failure',
      p_role: 'unknown',
      p_request_id: requestId,
      p_actor_id: null,
      p_hospital_id: null,
    });
  });

  it('rejects invalid input before RPC execution and reports RPC failures without private payloads', async () => {
    const { service, rpc } = auditHarness();
    const requestId = randomUUID();
    for (const event of [
      { action: 'unknown', role: 'patient', requestId },
      { action: 'auth_success', role: 'unknown-role', requestId },
      { action: 'auth_success', role: 'patient', requestId: null },
      { action: 'auth_success', role: 'patient', requestId: 'not-a-uuid' },
    ]) {
      await expect(service.recordAudit(event as never)).rejects.toThrow('Invalid authentication audit event');
    }
    expect(rpc).not.toHaveBeenCalled();

    const failed = auditHarness({ code: '42501', details: 'private-provider-detail' });
    await expect(failed.service.recordAudit({
      action: 'auth_success', role: 'patient', requestId, actorId: randomUUID(),
    })).rejects.toThrow('Authentication audit write failed');
  });
});


describe("Phase 7J authentication delivery choice", () => {
  it("retains the same request and cooldown buckets across WhatsApp and SMS", async () => {
    const counts=new Map<string,number>();
    const windows=new Map<string,number>();
    const rpc=vi.fn(async (_name:string, args:{p_bucket:string;p_max_attempts:number;p_window_seconds:number})=>{
      const count=(counts.get(args.p_bucket)??0)+1;
      counts.set(args.p_bucket,count);
      windows.set(args.p_bucket,args.p_window_seconds);
      return {data:count<=args.p_max_attempts,error:null};
    });
    const signInWithOtp=vi.fn(async ()=>({data:{},error:null}));
    const verifyOtp=vi.fn(async ()=>({data:{session:null},error:{}}));
    const key=randomBytes(32);
    const portal=createPatientPortal({
      service:{rpc} as never,createAuthClient:()=>({auth:{signInWithOtp,verifyOtp}} as never),
      issuer,rateLimitKey:key,keyId:"v1",keys:{v1:key},
    },{} as never,key);
    const phone="+15550100123";
    await portal.requestOtp(phone,"127.0.0.1","whatsapp");
    await portal.requestOtp(phone,"127.0.0.1","sms");
    expect(signInWithOtp).toHaveBeenCalledTimes(1);
    // Simulate expiration of only the existing 30-second buckets.
    for(const [bucket,seconds] of windows) if(seconds===30) counts.delete(bucket);
    await portal.requestOtp(phone,"127.0.0.1","sms");
    for(const [bucket,seconds] of windows) if(seconds===30) counts.delete(bucket);
    await portal.requestOtp(phone,"127.0.0.1","whatsapp");
    for(const [bucket,seconds] of windows) if(seconds===30) counts.delete(bucket);
    await portal.requestOtp(phone,"127.0.0.1","sms");
    expect(signInWithOtp).toHaveBeenCalledTimes(3);
    expect(signInWithOtp).toHaveBeenCalledWith({phone});
    for(let attempt=0;attempt<9;attempt++) await portal.verifyOtp(phone,"123456",false,"127.0.0.1");
    expect(verifyOtp).toHaveBeenCalledTimes(8);
  });
});

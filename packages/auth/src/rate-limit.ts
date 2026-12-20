import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';

const rules = {
  pin: { account: 5, ip: 30, seconds: 900 },
  password: { account: 5, ip: 20, seconds: 900 },
  mfa: { account: 5, ip: 30, seconds: 300 },
  branchEnrollment: { account: 10, ip: 30, seconds: 300 },
  staffEnrollment: { account: 10, ip: 30, seconds: 300 },
  platformEnrollment: { account: 5, ip: 30, seconds: 300 },
  staffSwitch: { account: 8, ip: 30, seconds: 300 },
  patientMfaSettings: { account: 5, ip: 30, seconds: 300 },
  patientRecoveryIntake: { account: 4, ip: 15, seconds: 600 },
  patientRecoveryAppeal: { account: 4, ip: 15, seconds: 600 },
  patientRecoveryDelivery: { account: 4, ip: 15, seconds: 600 },
  patientRecoveryDestination: { account: 1, ip: 15, seconds: 30 },
  patientRecoveryExchange: { account: 5, ip: 30, seconds: 300 },
  otp: { account: 4, ip: 15, seconds: 600 },
  otpVerify: { account: 8, ip: 30, seconds: 600 },
  otpCooldown: { account: 1, ip: 30, seconds: 30 },
} as const;

export type AuthAttempt = keyof typeof rules;

export type RateLimitKeys = Buffer | readonly [Buffer, Buffer];

type Bucket = { p_bucket: string; p_max_attempts: number; p_window_seconds: number };

interface RateLimitRpc {
  rpc(name: 'allow_auth_attempt', params: Bucket): PromiseLike<{ data: unknown; error: unknown }>;
  rpc(name: 'allow_auth_attempt_pair', params: Bucket & {
    p_previous_bucket: string;
  }): PromiseLike<{ data: unknown; error: unknown }>;
}

export async function allowAuthAttempt(
  database: RateLimitRpc,
  key: RateLimitKeys,
  purpose: AuthAttempt,
  account: string,
  trustedIp: string,
) {
  const [active, previous] = Buffer.isBuffer(key) ? [key] : key;
  if (!Object.hasOwn(rules, purpose) || !active || active.length < 32 ||
      (!Buffer.isBuffer(key) && (!previous || previous.length < 32 || previous.equals(active))) ||
      account.length < 1 || account.length > 256 || account.trim() !== account || /[\p{Cc}\p{Cs}]/u.test(account) ||
      !isIP(trustedIp) || trustedIp.includes('%')) return false;
  const ip = isIP(trustedIp) === 6 ? new URL('http://[' + trustedIp + ']').hostname.slice(1, -1) : trustedIp;
  const rule = rules[purpose];
  const check = async (scope: 'account' | 'ip', value: string) => {
    const message = purpose + ':' + scope + ':' + value;
    const bucket = (material: Buffer) => 'auth:v1:' + createHmac('sha256', material).update(message).digest('hex');
    const params = { p_bucket: bucket(active), p_max_attempts: rule[scope], p_window_seconds: rule.seconds };
    const result = previous
      ? await database.rpc('allow_auth_attempt_pair', { ...params, p_previous_bucket: bucket(previous) })
      : await database.rpc('allow_auth_attempt', params);
    return !result.error && result.data === true;
  };
  try {
    return await check('ip', ip) && await check('account', account);
  } catch {
    return false;
  }
}

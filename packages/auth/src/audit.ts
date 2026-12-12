import { randomUUID } from 'node:crypto';
import { isId } from './index';

const actions = [
  'auth_success', 'auth_failure', 'mfa_challenge', 'mfa_success', 'mfa_failure',
  'session_created', 'session_revoked', 'credential_rotated', 'account_deactivated', 'suspicious_attempt',
] as const;
const actorTypes = ['patient', 'doctor', 'receptionist', 'admin', 'superadmin', 'station', 'unknown'] as const;
export type AuthAuditEvent = {
  action: typeof actions[number];
  role: typeof actorTypes[number];
  requestId: string;
  actorId?: string;
  hospitalId?: string;
};

export function authAuditRecord(event: AuthAuditEvent) {
  if (!actions.includes(event.action) || !actorTypes.includes(event.role) || !isId(event.requestId) ||
      (event.actorId !== undefined && !isId(event.actorId)) ||
      (event.hospitalId !== undefined && !isId(event.hospitalId))) throw new Error('Invalid authentication audit event');
  return {
    action: event.action,
    role: event.role,
    request_id: event.requestId,
    user_id: event.actorId ?? null,
    hospital_id: event.hospitalId ?? null,
    entity_type: 'authentication',
    entity_id: event.actorId ?? event.requestId,
  };
}

const diagnosticPortals = ['patient', 'hospital', 'admin'] as const;
const failureCodes = ['request_failed', 'login_audit_failed', 'logout_audit_failed'] as const;

export function logAuthFailure(portal: typeof diagnosticPortals[number], code: typeof failureCodes[number]) {
  if (!diagnosticPortals.includes(portal) || !failureCodes.includes(code)) return;
  console.error('OCAIS authentication event', { code, portal, requestId: randomUUID() });
}

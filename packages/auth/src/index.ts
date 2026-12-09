export type Portal = 'hospital' | 'patient' | 'admin' | 'scan' | 'display';
export type Identity =
  | { role: 'patient'; patientId: string; authUserId: string }
  | { role: 'doctor'; staffId: string; hospitalId: string; doctorId: string }
  | { role: 'receptionist' | 'admin'; staffId: string; hospitalId: string }
  | { role: 'superadmin'; operatorId: string }
  | { role: 'station'; deviceId: string; hospitalId: string; doctorId: string; stationType: 'SCAN' | 'DISPLAY' };

export interface AuthSession {
  identity: Identity;
  portal: Portal;
  authenticatedAt: number;
  expiresAt: number;
}

export function isId(value: unknown): value is string {
  return typeof value === 'string' && value.length === 36 &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(value);
}

export function parseIdentity(input: unknown): Identity | null {
  if (!input || typeof input !== 'object') return null;
  const { role, patientId, authUserId, staffId, hospitalId, doctorId, operatorId, deviceId, stationType } =
    input as Record<string, unknown>;
  let identity: Identity | undefined;
  switch (role) {
    case 'patient':
      if (isId(patientId) && isId(authUserId)) identity = { role, patientId, authUserId };
      break;
    case 'doctor':
      if (isId(staffId) && isId(hospitalId) && isId(doctorId)) identity = { role, staffId, hospitalId, doctorId };
      break;
    case 'receptionist':
    case 'admin':
      if (isId(staffId) && isId(hospitalId)) identity = { role, staffId, hospitalId };
      break;
    case 'superadmin':
      if (isId(operatorId)) identity = { role, operatorId };
      break;
    case 'station':
      if (isId(deviceId) && isId(hospitalId) && isId(doctorId) && (stationType === 'SCAN' || stationType === 'DISPLAY')) {
        identity = { role, deviceId, hospitalId, doctorId, stationType };
      }
      break;
  }
  return identity && Object.keys(input).length === Object.keys(identity).length &&
    Object.keys(identity).every((key) => Object.hasOwn(input, key)) ? identity : null;
}

export function portalFor(identity: Identity): Portal {
  switch (identity.role) {
    case 'patient': return 'patient';
    case 'superadmin': return 'admin';
    case 'station': return identity.stationType === 'SCAN' ? 'scan' : 'display';
    default: return 'hospital';
  }
}

export function requireHospitalAccess(identity: Identity | null, hospitalId: string) {
  if (!identity || !('hospitalId' in identity) || identity.hospitalId !== hospitalId) throw new Error('Access denied');
  return identity;
}

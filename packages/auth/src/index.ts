/**
 * @ocaise/auth - Authentication utilities
 * Phase 3: Minimal foundation - full implementation deferred to Phase 5
 */

// Types for session and auth
export interface AuthSession {
  subjectId: string;
  role: 'patient' | 'doctor' | 'receptionist' | 'admin' | 'superadmin' | 'station';
  hospitalId?: string;
  staffId?: string;
  doctorId?: string;
  stationType?: 'SCAN' | 'DISPLAY';
  expiresAt: number;
}

export const SESSION_COOKIE = 'ocais_session';
export const PENDING_PATIENT_COOKIE = 'ocais_pending_patient';

/**
 * Phase 5: Implement PIN hashing with scrypt
 * Phase 5: Implement TOTP verification
 * Phase 5: Implement session management
 * Phase 5: Implement rate limiting
 */

// Placeholder exports - Phase 5 implementation
export async function hashPin(_pin: string): Promise<string> {
  // Phase 5: Implement with scrypt
  throw new Error('Not implemented in Phase 3');
}

export async function verifyPin(_pin: string, _hash: string): Promise<boolean> {
  // Phase 5: Implement verification
  throw new Error('Not implemented in Phase 3');
}

export async function createSessionCookie(_identity: unknown): Promise<string> {
  // Phase 5: Implement session creation
  throw new Error('Not implemented in Phase 3');
}

export async function getSession(_request: Request): Promise<AuthSession | null> {
  // Phase 5: Implement session retrieval
  throw new Error('Not implemented in Phase 3');
}
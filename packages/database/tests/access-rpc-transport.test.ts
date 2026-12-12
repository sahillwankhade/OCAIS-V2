import { execFile } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAuthService } from '../../auth/src/service';

const execFileAsync = promisify(execFile);
const apiUrl = process.env.OCAIS_TEST_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const serviceKey = process.env.OCAIS_TEST_SERVICE_KEY
  ?? 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

async function query(sql: string) {
  const container = process.env.OCAIS_TEST_PSQL_CONTAINER;
  const args = ['-XqAtw', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', sql];
  const { stdout } = await execFileAsync(
    container ? 'docker' : (process.env.OCAIS_TEST_PSQL ?? 'psql'),
    container ? ['exec', container, 'psql', ...args] : ['-h', '127.0.0.1', '-p', '54322', ...args],
    { env: { ...process.env, PGPASSWORD: 'postgres' }, timeout: 8_000 },
  );
  return stdout.trim();
}

describe('authentication audit RPC transport', () => {
  const service = createClient(apiUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const auth = createAuthService({
    service,
    createAuthClient: () => service,
    issuer: apiUrl + '/auth/v1',
    rateLimitKey: randomBytes(32),
    totpKeys: {},
  });
  const hospitalId = randomUUID();
  const actorId = randomUUID();
  const requestIds = Array.from({ length: 4 }, () => randomUUID());

  beforeAll(async () => {
    await query(`
      INSERT INTO public.hospitals(id,name,address,city,state,pincode,phone,email)
      VALUES (
        '${hospitalId}','Synthetic transport hospital','Fixture','Pune','Maharashtra',
        '411001','+1555-${randomUUID()}','transport-${randomUUID()}@example.test'
      );
    `);
  });

  afterAll(async () => {
    await query(`
      DELETE FROM public.audit_logs WHERE request_id IN ('${requestIds.join("','")}');
      DELETE FROM public.hospitals WHERE id='${hospitalId}';
    `);
  });

  it('preserves all nullable identifier combinations through the application and PostgREST', async () => {
    const cases = [
      { requestId: requestIds[0]!, actorId, hospitalId },
      { requestId: requestIds[1]!, hospitalId },
      { requestId: requestIds[2]!, actorId },
      { requestId: requestIds[3]! },
    ];

    for (const event of cases) {
      await auth.recordAudit({
        action: 'auth_failure',
        role: 'unknown',
        ...event,
      });
    }

    const rows = await query(`
      SELECT request_id, action, role, coalesce(user_id::text,'NULL'),
             coalesce(hospital_id::text,'NULL'), entity_type, entity_id,
             metadata IS NULL, old_state IS NULL, new_state IS NULL,
             ip_address IS NULL, user_agent IS NULL
      FROM public.audit_logs
      WHERE request_id IN ('${requestIds.join("','")}')
      ORDER BY request_id;
    `);

    const actual = new Map(rows.split(/\r?\n/u).map((row) => {
      const [requestId, ...rest] = row.split('|');
      return [requestId!, rest.join('|')];
    }));
    expect(actual.size).toBe(4);
    for (const event of cases) {
      expect(actual.get(event.requestId)).toBe([
        'auth_failure',
        'unknown',
        event.actorId ?? 'NULL',
        event.hospitalId ?? 'NULL',
        'authentication',
        event.actorId ?? event.requestId,
        't',
        't',
        't',
        't',
        't',
      ].join('|'));
    }
  }, 20_000);
});

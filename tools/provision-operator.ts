import { parseArgs } from 'node:util';
import { getServerClient } from '../packages/database/src';
import { provisionOperator } from '../packages/auth/src/operator-provision';

async function main() {
  const { values } = parseArgs({
    options: {
      portal: { type: 'string' }, account: { type: 'string' }, hospital: { type: 'string' },
      ticket: { type: 'string' }, recovery: { type: 'boolean' },
    },
  });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url || !/^http:\/\/127\.0\.0\.1:\d+$/u.test(url) ||
      !values.account || !values.ticket || process.stdin.isTTY || process.stdout.isTTY ||
      process.env.CI || process.env.NODE_ENV === 'production') {
    throw new Error('Provisioning requires isolated localhost Auth and separate protected input and result channels');
  }
  if (values.portal !== 'hospital' || !values.hospital || values.recovery) {
    throw new Error('The compatibility command supports only initial Hospital enrollment');
  }
  let credential = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) {
    credential += chunk;
    if (credential.length > 512) throw new Error('Credential exceeds supported length');
  }
  credential = credential.replace(/\r?\n$/u, '');
  const result = await provisionOperator(getServerClient(), {
    accountId: values.account, operatorReference: values.ticket, credential,
    portal: 'hospital', hospitalId: values.hospital,
  });
  // Stdout is the designated local invitation handoff, never a diagnostic sink.
  process.stdout.write(JSON.stringify(result) + '\n');
}

void main().catch(() => {
  process.stderr.write('Provisioning was denied or could not finish. Use the ticket and server audit trail to reconcile.\n');
  process.exitCode = 1;
});

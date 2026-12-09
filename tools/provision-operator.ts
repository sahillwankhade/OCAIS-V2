import { parseArgs } from 'node:util';
import { getServerClient } from '../packages/database/src';
import { provisionOperator } from '../packages/auth/src/operator-provision';

try {
  const { values } = parseArgs({
    options: {
      portal: { type: 'string' }, account: { type: 'string' }, hospital: { type: 'string' },
      ticket: { type: 'string' }, recovery: { type: 'boolean' },
    },
  });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url || !/^http:\/\/127\.0\.0\.1:\d+$/u.test(url) ||
      !values.account || !values.ticket || process.stdin.isTTY) {
    throw new Error('Provisioning requires isolated localhost Auth, an approved ticket and masked credential input');
  }
  if (values.portal !== 'admin' && (values.portal !== 'hospital' || !values.hospital || values.recovery)) {
    throw new Error('Invalid operator provisioning mode');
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
    ...(values.portal === 'admin'
      ? { portal: 'admin', blocklist: process.env.OCAIS_PASSWORD_BLOCKLIST ?? '', recovery: values.recovery === true }
      : { portal: 'hospital', hospitalId: values.hospital! }),
  });
  process.stdout.write(JSON.stringify(result) + '\n');
} catch {
  process.stderr.write('Provisioning was denied or could not finish. Use the ticket and server audit trail to reconcile.\n');
  process.exitCode = 1;
}

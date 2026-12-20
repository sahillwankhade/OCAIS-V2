import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';

export type Method = 'upi' | 'qr' | 'link';
export type ProviderAttempt = { id: string; orderRef: string; method: Method; expiresAt: string };
export type ProviderEvent = { attemptId: string; orderRef: string; merchant: string; environment: string; currency: 'INR';
  amountPaise: number; status: 'captured' | 'no_debit' | 'uncertain'; paymentRef: string };

// The real request contract is deliberately separated from transport. Account enablement and credentials are release gates.
export function razorpayRequest(attempt: ProviderAttempt) {
  if (attempt.method === 'qr') return {
    path: '/v1/payments/qr_codes',
    body: { type: 'upi_qr', usage: 'single_use', fixed_amount: true, payment_amount: 2000,
      description: 'OCAIS paid service', close_by: Math.floor(Date.parse(attempt.expiresAt)/1000),
      notes: { request_ref: attempt.id } },
  };
  return {
    path: '/v1/payment_links',
    body: { upi_link: true, amount: 2000, currency: 'INR', reference_id: attempt.id,
      expire_by: Math.floor(Date.parse(attempt.expiresAt)/1000), accept_partial: false,
      description: 'OCAIS paid service', notify: { sms: false, email: false } },
  };
}

export function verifyWebhook(raw: Buffer, signature: string, secret: string) {
  if (!secret || !/^[0-9a-f]{64}$/u.test(signature)) return false;
  return timingSafeEqual(Buffer.from(signature,'hex'), createHmac('sha256',secret).update(raw).digest());
}

export interface PaymentProvider {
  recover(attempt: ProviderAttempt): { reference: string; payload: string };
  event(attempt: ProviderAttempt, status: ProviderEvent['status']): { body: string; signature: string; eventId: string };
}

// The local adapter cannot issue an actionable payment URL, collect money or contact a provider.
export function syntheticProvider(key: string): PaymentProvider {
  return {
    recover(attempt) {
      razorpayRequest(attempt);
      return { reference: attempt.orderRef, payload: 'ocais-test:2000:INR:'+attempt.orderRef };
    },
    event(attempt,status) {
      const body=JSON.stringify({ attemptId:attempt.id,orderRef:attempt.orderRef,merchant:'ocais-local-fixture',
        environment:'synthetic',currency:'INR',amountPaise:2000,status,paymentRef:'fixture_'+attempt.id } satisfies ProviderEvent);
      return {body,signature:createHmac('sha256',key).update(body).digest('hex'),eventId:attempt.id+'_'+status};
    },
  };
}

import 'server-only';

import { setTimeout as delay } from 'node:timers/promises';

const privateHeaders = {
  'Cache-Control': 'private, no-store, no-transform',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

export async function liveStream(request: Request, read: (signal: AbortSignal) => Promise<unknown>) {
  const abort = new AbortController();
  const signal = AbortSignal.any([request.signal, abort.signal, AbortSignal.timeout(30_000)]);
  const rotateAt = Date.now() + 24_000;
  const encoder = new TextEncoder();
  let sequence = 0;

  async function authorizedSnapshot() {
    const deadline = new AbortController();
    const check = AbortSignal.any([signal, deadline.signal]);
    try {
      return await Promise.race([read(check), delay(4000, null, { signal: check })]);
    } finally {
      deadline.abort();
    }
  }

  let snapshot: unknown;
  try {
    snapshot = await authorizedSnapshot();
  } catch {
    return new Response(null, { status: 503, headers: privateHeaders });
  }
  if (snapshot == null || signal.aborted) return new Response(null, { status: 403, headers: privateHeaders });

  // No protected backlog: every pull after admission authorizes a fresh
  // projection. A frame already authorized before revocation cannot be recalled.
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        if (sequence !== 0) {
          await delay(2000, undefined, { signal });
          if (Date.now() >= rotateAt) {
            controller.enqueue(encoder.encode('{"type":"reconnect"}\n'));
            controller.close();
            return;
          }
          snapshot = await authorizedSnapshot();
        }
        if (signal.aborted) {
          controller.close();
        } else if (snapshot == null) {
          controller.enqueue(encoder.encode('{"type":"unavailable"}\n'));
          controller.close();
        } else {
          controller.enqueue(encoder.encode(JSON.stringify({
            type: 'snapshot', sequence: ++sequence, checkedAt: Date.now(), data: snapshot,
          }) + '\n'));
        }
      } catch {
        if (!abort.signal.aborted) controller.close();
      }
    },
    cancel: () => abort.abort(),
  }, { highWaterMark: 0 });
  return new Response(body, { headers: {
    ...privateHeaders, 'Content-Type': 'application/x-ndjson; charset=utf-8', 'X-Accel-Buffering': 'no',
  } });
}

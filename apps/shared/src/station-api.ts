import 'server-only';

import { isId } from '@ocaise/auth';
import { getServerClient } from '@ocaise/database';
import { liveStream } from './live-stream';

const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
};

export async function stationRequest(request: Request, capability: 'scan' | 'display') {
  const denied = () => Response.json({ error: 'Station access denied.' }, { status: 403, headers });
  const device = request.headers.get('x-ocais-device');
  const authorization = request.headers.get('authorization');
  const token = authorization?.length === 71 ? /^Bearer ([0-9a-f]{64})$/u.exec(authorization)?.[1] : undefined;
  if (!isId(device) || !token) return denied();
  try {
    const database = getServerClient();
    const params = { p_device_id: device, p_credential: token };
    if (capability === 'display') {
      if (new URL(request.url).searchParams.get('live') === '1') {
        return liveStream(request, async (signal) => {
          const { data, error } = await database.rpc('read_station_display', params).abortSignal(signal);
          return error ? null : data;
        });
      }
      const { data, error } = await database.rpc('read_station_display', params);
      return error || !data ? denied() : Response.json(data, { headers });
    }
    // The bounded identifier header is not a patient credential. Ignore URLs
    // and cookies and never log the raw station or identifier values.
    const identifier = request.headers.get('x-ocais-scan-identifier');
    if (!identifier || identifier.length !== 64 || !/^[0-9a-f]{64}$/u.test(identifier)) return denied();
    const { data, error } = await database.rpc('verify_station_identifier', { ...params, p_identifier: identifier });
    return error || !data ? denied() : Response.json(data, { headers });
  } catch {
    return Response.json({ error: 'Station service unavailable.' }, { status: 503, headers });
  }
}

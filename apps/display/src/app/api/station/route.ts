import { stationRequest } from '../../../../../shared/src/station-api';

export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  return stationRequest(request, 'display');
}

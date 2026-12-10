import { stationRequest } from '../../../../../shared/src/station-api';

export const dynamic = 'force-dynamic';

export function POST(request: Request) {
  return stationRequest(request, 'scan');
}

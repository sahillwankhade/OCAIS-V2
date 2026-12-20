import { phase7kStationNotices } from '../../../../../shared/src/portal-auth';
export const dynamic = 'force-dynamic';
export const GET = (request: Request) => phase7kStationNotices(request, 'display');

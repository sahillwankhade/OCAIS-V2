import { phase7kRequest } from '@ocaise/apps-shared/portal-auth';
export const dynamic = 'force-dynamic';
export const POST = (request: Request) => phase7kRequest(request, 'hospital');

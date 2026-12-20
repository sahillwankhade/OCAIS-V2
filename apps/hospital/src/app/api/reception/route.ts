import { phase7fRequest } from '@ocaise/apps-shared/portal-auth';

export const dynamic = 'force-dynamic';
export const POST = (request: Request) => phase7fRequest(request, 'hospital');

import { phase7iRequest } from '@ocaise/apps-shared/portal-auth';

export const dynamic = 'force-dynamic';
export const POST = (request: Request) => phase7iRequest(request, 'hospital');

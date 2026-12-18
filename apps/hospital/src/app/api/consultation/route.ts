import { phase7gRequest, smartQueueLive } from '@ocaise/apps-shared/portal-auth';

export const dynamic = 'force-dynamic';
export const POST = phase7gRequest;

export const GET = (request: Request) => smartQueueLive(request, 'hospital');

import { smartQueueLive } from '@ocaise/apps-shared/portal-auth';

export const dynamic = 'force-dynamic';
export const GET = (request: Request) => smartQueueLive(request, 'patient');

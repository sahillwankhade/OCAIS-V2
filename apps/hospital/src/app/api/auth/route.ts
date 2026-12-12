import { portalAuthGet, portalAuthPost } from '@ocaise/apps-shared/portal-auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export function GET(request: Request) { return portalAuthGet(request, 'hospital'); }
export function POST(request: Request) { return portalAuthPost(request, 'hospital'); }

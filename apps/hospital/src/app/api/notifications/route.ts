import { phase7jRequest } from '@ocaise/apps-shared/portal-auth';
export const dynamic='force-dynamic';
export const POST=(request:Request)=>phase7jRequest(request,'hospital');

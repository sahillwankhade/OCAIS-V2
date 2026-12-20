import { phase7eRequest } from "@ocaise/apps-shared/portal-auth";

export function POST(request: Request) {
  return phase7eRequest(request, "hospital");
}

import { phase7dRequest } from "@ocaise/apps-shared/portal-auth";

export function POST(request: Request) {
  return phase7dRequest(request, "hospital");
}

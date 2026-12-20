import { staffRequest } from "@ocaise/apps-shared/staff-api";

export function POST(request: Request) {
  return staffRequest(request, "admin");
}

import { branchRequest } from '@ocaise/apps-shared/branch-api';

export function POST(request: Request) {
  return branchRequest(request, 'hospital');
}

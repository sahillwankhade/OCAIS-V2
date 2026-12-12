import { AuthScreen } from '@ocaise/apps-shared/auth-screen';

export const dynamic = 'force-dynamic';
export default async function Login({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  return <AuthScreen portal="hospital" expired={(await searchParams).expired === '1'} />;
}

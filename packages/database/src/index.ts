/**
 * @ocaise/database - Supabase client and database utilities
 * Minimal foundation for Phase 3
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let browserClient: SupabaseClient | null = null;
let serverClient: SupabaseClient | null = null;

export function getBrowserClient(): SupabaseClient {
  if (browserClient) return browserClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error('Supabase URL and publishable key must be configured');
  }

  browserClient = createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  return browserClient;
}

export function getServerClient(): SupabaseClient {
  if (serverClient) return serverClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error('Supabase URL and service role key must be configured');
  }

  serverClient = createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  return serverClient;
}

export function isolatedAuthFetch(transport: typeof fetch = fetch): typeof fetch {
  return async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const options = { ...init, cache: 'no-store' as const, signal: AbortSignal.timeout(15_000) };
    if (!url.pathname.endsWith('/auth/v1/token') || url.searchParams.get('grant_type') !== 'refresh_token') {
      return transport(input, options);
    }

    // GoTrue retries transport errors internally. A lost refresh response may
    // already have rotated the token, so surface an ambiguous outcome as terminal.
    try {
      const response = await transport(input, { ...options, redirect: 'error' });
      if (response.status < 500) return response;
      await response.body?.cancel().catch(() => {});
    } catch {
      // No response means the provider outcome is unknown.
    }
    return Response.json({ msg: 'The refresh outcome is unknown.' }, { status: 409 });
  };
}

export function createIsolatedAuthClient(accessToken?: string): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error('Supabase Auth is unavailable');
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: {
      fetch: isolatedAuthFetch(),
      ...(accessToken ? { headers: { Authorization: 'Bearer ' + accessToken } } : {}),
    },
  });
}

export type { SupabaseClient };

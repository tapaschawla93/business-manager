import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SheetCopyError } from '@/lib/googleSheet/errors';

/**
 * Forces the signed-in user's JWT onto every Supabase request so RLS applies.
 * The anon key stays in `apikey`. This client never uses the service role.
 */
export function fetchWithUserAccessToken(
  accessToken: string,
  anonKey: string,
  baseFetch: typeof fetch = fetch,
): typeof fetch {
  return (input, init) => {
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    headers.set('apikey', anonKey);
    headers.set('Authorization', `Bearer ${accessToken}`);
    if (input instanceof Request) {
      return baseFetch(new Request(input, { headers }));
    }
    return baseFetch(input, { ...init, headers });
  };
}

export function bearerToken(req: Request): string | null {
  const header = req.headers.get('authorization');
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match?.[1] ?? null;
}

export function createSupabaseForAccessToken(url: string, anonKey: string, accessToken: string): SupabaseClient {
  return createClient(url, anonKey, {
    global: { fetch: fetchWithUserAccessToken(accessToken, anonKey) },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export async function requireUserClient(accessToken: string): Promise<{ supabase: SupabaseClient; userId: string }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new SheetCopyError('Supabase is not configured on the server.', 'read');
  }
  const supabase = createSupabaseForAccessToken(url, anonKey, accessToken);
  const { data, error } = await supabase.auth.getUser(accessToken);
  if (error || !data.user) {
    throw new SheetCopyError('Sign in again, then try the copy.', 'unauthenticated');
  }
  return { supabase, userId: data.user.id };
}

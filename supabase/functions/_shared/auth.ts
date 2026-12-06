import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

/** Service-role client: bypasses RLS. Only use after checking the caller. */
export function adminClient(): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
}

export type Caller = { id: string; email: string | null; role: 'owner' | 'instructor' | 'client'; displayName: string | null };

/** The signed-in user behind the request, with their role. Null when not signed in. */
export async function getCaller(req: Request, admin: SupabaseClient): Promise<Caller | null> {
  const jwt = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!jwt) return null;
  const { data, error } = await admin.auth.getUser(jwt);
  if (error || !data.user) return null;
  const { data: profile } = await admin
    .from('profiles').select('role, display_name').eq('id', data.user.id).single();
  if (!profile) return null;
  return { id: data.user.id, email: data.user.email ?? null, role: profile.role, displayName: profile.display_name };
}

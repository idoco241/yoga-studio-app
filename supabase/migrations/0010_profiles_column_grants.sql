-- The "profiles: update own" RLS policy limits which ROW a user can update,
-- not which COLUMNS. Without column grants a client could set their own
-- role to 'owner'. Restrict API roles to the self-service columns; role
-- changes go through the Supabase dashboard (service role).

revoke update on public.profiles from anon, authenticated;
grant update (display_name, preferred_language, push_token) on public.profiles to authenticated;

-- Review and apply separately to the deployed Supabase database.
-- Own-row RLS alone does not protect privilege columns.
begin;
revoke update on table public.profiles from anon, authenticated, public;
revoke insert, delete on table public.profiles from anon, authenticated, public;
grant update (prefs) on table public.profiles to authenticated;
-- Invite redemption runs in the existing SECURITY DEFINER function;
-- the auth signup trigger also has server-side privileges.
commit;

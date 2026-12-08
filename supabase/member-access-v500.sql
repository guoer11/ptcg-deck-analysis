create table public.analysis_members (
 email text primary key check (email=lower(btrim(email)) and char_length(email) between 3 and 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
 enabled boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.analysis_members enable row level security;
revoke all on public.analysis_members from public,anon,authenticated;
grant select,insert,update,delete on public.analysis_members to service_role;
create schema if not exists analysis_private;
revoke all on schema analysis_private from public,anon,authenticated;
-- Current database state, not stale role claims. Require a verified matching Google identity for members.
create function analysis_private.role_for(p_user uuid) returns text language sql stable security definer set search_path='' as $$
 select coalesce((select case when u.raw_app_meta_data->>'jp_analysis_admin'='true' then 'admin'
 when u.email_confirmed_at is not null and exists(select 1 from public.analysis_members m where m.email=lower(u.email) and m.enabled)
 and exists(select 1 from auth.identities i where i.user_id=u.id and i.provider='google' and lower(i.identity_data->>'email')=lower(u.email) and i.identity_data->>'email_verified'='true') then 'member' else '' end
 from auth.users u where u.id=p_user and (u.banned_until is null or u.banned_until<=now()) and u.deleted_at is null),'');
$$;
revoke all on function analysis_private.role_for(uuid) from public,anon,authenticated;
grant usage on schema analysis_private to service_role;
grant execute on function analysis_private.role_for(uuid) to service_role;
create function public.analysis_role_v500(p_user uuid) returns text language sql stable security invoker set search_path='' as $$ select analysis_private.role_for(p_user); $$;
revoke all on function public.analysis_role_v500(uuid) from public,anon,authenticated;
grant execute on function public.analysis_role_v500(uuid) to service_role;
-- Narrow RLS helper: takes no user-controlled ID, checks only the caller.
create function analysis_private.can_research() returns boolean language sql stable security definer set search_path='' as $$
 select analysis_private.role_for(auth.uid()) in ('admin','member');
$$;
revoke all on function analysis_private.can_research() from public,anon,authenticated;
grant usage on schema analysis_private to authenticated;
grant execute on function analysis_private.can_research() to authenticated;
alter policy personal_decks_owner_admin on public.personal_decks to authenticated
 using (owner_id=(select auth.uid()) and (select analysis_private.can_research()))
 with check (owner_id=(select auth.uid()) and (select analysis_private.can_research()));

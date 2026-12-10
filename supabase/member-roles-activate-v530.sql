-- Activate delegated administration only after owner-gated jp-analysis is deployed.
create or replace function analysis_private.role_for(p_user uuid) returns text language sql stable security definer set search_path='' as $$
 select coalesce((select case when u.raw_app_meta_data->>'jp_analysis_admin'='true' then 'admin'
 when u.email_confirmed_at is not null
 and exists(select 1 from auth.identities i where i.user_id=u.id and i.provider='google' and lower(i.identity_data->>'email')=lower(u.email) and i.identity_data->>'email_verified'='true')
 then coalesce((select m.member_role from public.analysis_members m where m.email=lower(u.email) and m.enabled),'') else '' end
 from auth.users u where u.id=p_user and (u.banned_until is null or u.banned_until<=now()) and u.deleted_at is null),'');
$$;
revoke all on function analysis_private.role_for(uuid) from public,anon,authenticated;
grant execute on function analysis_private.role_for(uuid) to service_role;

alter table public.analysis_members add column member_role text not null default 'member' check (member_role in ('member','admin'));
-- Owner capability is separate from delegated administration. Existing role resolution stays unchanged until the Edge gate is deployed.
create function analysis_private.access_for_v530(p_user uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('role',r.role,'owner',r.role='admin' and exists(select 1 from auth.users u where u.id=p_user and u.raw_app_meta_data->>'jp_analysis_admin'='true' and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())))
 from (select analysis_private.role_for(p_user) as role) r;
$$;
revoke all on function analysis_private.access_for_v530(uuid) from public,anon,authenticated;
grant execute on function analysis_private.access_for_v530(uuid) to service_role;
create function public.analysis_access_v530(p_user uuid) returns jsonb language sql stable security invoker set search_path='' as $$ select analysis_private.access_for_v530(p_user); $$;
revoke all on function public.analysis_access_v530(uuid) from public,anon,authenticated;
grant execute on function public.analysis_access_v530(uuid) to service_role;

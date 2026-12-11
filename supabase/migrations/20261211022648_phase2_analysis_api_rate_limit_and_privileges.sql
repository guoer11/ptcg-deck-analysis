revoke execute on function public.rls_auto_enable() from public,anon,authenticated;
revoke truncate,references,trigger on all tables in schema public from anon,authenticated;
create table if not exists analysis_private.api_rate_windows (
 user_id uuid not null,
 scope text not null check(scope in ('jp-research','international-research','jp-analysis','jp-card-catalog')),
 window_start timestamptz not null,
 requests integer not null check(requests>0),
 primary key(user_id,scope)
);
alter table analysis_private.api_rate_windows enable row level security;
revoke all on table analysis_private.api_rate_windows from public,anon,authenticated;
create or replace function public.analysis_api_rate_allow(p_user uuid,p_scope text,p_cost integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare used integer; bucket timestamptz:=date_trunc('minute',clock_timestamp());
begin
 if p_user is null or p_scope is null or p_scope not in ('jp-research','international-research','jp-analysis','jp-card-catalog') or p_cost is null or p_cost not between 1 and 10 then return false; end if;
 insert into analysis_private.api_rate_windows as w(user_id,scope,window_start,requests) values(p_user,p_scope,bucket,p_cost)
 on conflict(user_id,scope) do update set window_start=excluded.window_start,requests=case when w.window_start=excluded.window_start then w.requests+excluded.requests else excluded.requests end
 where w.window_start<>excluded.window_start or w.requests+excluded.requests<=600
 returning requests into used;
 return used is not null;
end; $$;
revoke all on function public.analysis_api_rate_allow(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.analysis_api_rate_allow(uuid,text,integer) to service_role;

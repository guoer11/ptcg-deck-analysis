create table public.event_visit_v650(
 user_id uuid not null references auth.users(id) on delete cascade,
 market text not null check(market in ('JP','TW','INT')),
 event_key text not null check((market in ('JP','TW') and event_key ~ '^[1-9][0-9]{0,15}$') or (market='INT' and event_key ~ '^[1-9][0-9]{0,15}:(JR|SR|MA)$')),
 viewed_at timestamptz not null default now(),
 primary key(user_id,market,event_key)
);
alter table public.event_visit_v650 enable row level security;
revoke all on public.event_visit_v650 from public,anon,authenticated,service_role;
grant select,insert,delete on public.event_visit_v650 to service_role;
create function public.event_visit_apply_v650(p_user uuid,p_action text,p_market text default null,p_key text default null) returns jsonb
language plpgsql security invoker set search_path='' as $$
begin
 if p_user is null then raise exception 'invalid user'; end if;
 if p_action='list' then
  return (select jsonb_build_object('rows',coalesce(jsonb_agg(jsonb_build_object('market',market,'key',event_key) order by market,event_key),'[]'::jsonb)) from public.event_visit_v650 where user_id=p_user);
 end if;
 if p_market is null or p_market not in ('JP','TW','INT') then raise exception 'invalid market'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,650));
 if p_action='reset' then
  delete from public.event_visit_v650 where user_id=p_user and market=p_market;
  return jsonb_build_object('saved',true);
 elsif p_action='mark' then
  if p_key is null or not ((p_market in ('JP','TW') and p_key ~ '^[1-9][0-9]{0,15}$') or (p_market='INT' and p_key ~ '^[1-9][0-9]{0,15}:(JR|SR|MA)$')) then raise exception 'invalid key'; end if;
  if exists(select 1 from public.event_visit_v650 where user_id=p_user and market=p_market and event_key=p_key) then return jsonb_build_object('saved',true); end if;
  if (select count(*) from public.event_visit_v650 where user_id=p_user)>=20000 then return jsonb_build_object('saved',false,'error','瀏覽紀錄已達上限，請清除不需要的地區紀錄'); end if;
  insert into public.event_visit_v650(user_id,market,event_key) values(p_user,p_market,p_key) on conflict do nothing;
  return jsonb_build_object('saved',true);
 end if;
 raise exception 'invalid action';
end;
$$;
revoke all on function public.event_visit_apply_v650(uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.event_visit_apply_v650(uuid,text,text,text) to service_role;
comment on table public.event_visit_v650 is 'Private per-account event visit markers; independent of results, cards and statistics.';

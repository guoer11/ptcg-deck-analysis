
create table public.jp_player_review_v590 (
 event_id bigint primary key references public.jp_events(event_id),
 reason text not null check(reason in ('snapshot_mismatch','incomplete_snapshot','invalid_fields')),
 old_count integer, new_count integer,
 updated_at timestamptz not null default now()
);
alter table public.jp_player_review_v590 enable row level security;
revoke all on public.jp_player_review_v590 from public,anon,authenticated;
grant select,insert,update,delete on public.jp_player_review_v590 to service_role;
create function public.jp_player_review_mark_v590(p_event_id bigint,p_reason text,p_count integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if p_reason not in ('incomplete_snapshot','invalid_fields') or p_count is not null and p_count not between 0 and 100000 then raise exception 'invalid review reason'; end if;
 if not exists(select 1 from public.jp_events where event_id=p_event_id and source_kind='live') then raise exception 'event not archived'; end if;
 insert into public.jp_player_review_v590(event_id,reason,old_count,new_count)
 values(p_event_id,p_reason,(select count(*) from public.jp_results where event_id=p_event_id),p_count)
 on conflict(event_id) do update set reason=excluded.reason,old_count=excluded.old_count,new_count=excluded.new_count,updated_at=now();
 return jsonb_build_object('review',true);
end $$;
create function public.jp_player_review_save_v590(p_event_id bigint,p_rows jsonb,p_confirm text default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb; archived jsonb; incoming jsonb; old_only jsonb; new_only jsonb; signature text; n int; old_n int; event_meta jsonb; missing bool;
begin
 perform pg_catalog.pg_advisory_xact_lock(p_event_id);
 begin
  result:=public.jp_player_save_v590(p_event_id,p_rows);
  delete from public.jp_player_review_v590 where event_id=p_event_id;
  return result||jsonb_build_object('review',false);
 exception when raise_exception then
  if sqlerrm<>'official snapshot differs from archived results; no changes saved' then raise; end if;
 end;
 select to_jsonb(e) into event_meta from public.jp_events e where e.event_id=p_event_id and e.source_kind='live';
 select coalesce(jsonb_agg(jsonb_build_object('rank',rank,'points',points,'deck_code',deck_code) order by rank,points,deck_code),'[]'::jsonb),count(*) into archived,old_n from public.jp_results where event_id=p_event_id;
 select jsonb_agg(jsonb_build_object('rank',(x->>'rank')::int,'points',(x->>'point')::int,'deck_code',x->>'deck_id') order by (x->>'rank')::int,(x->>'point')::int,x->>'deck_id'),count(*) into incoming,n from jsonb_array_elements(p_rows) x;
 select coalesce(jsonb_agg(x),'[]'::jsonb) into old_only from (select x from jsonb_array_elements(archived) x except all select x from jsonb_array_elements(incoming) x) d;
 select coalesce(jsonb_agg(x),'[]'::jsonb) into new_only from (select x from jsonb_array_elements(incoming) x except all select x from jsonb_array_elements(archived) x) d;
 signature:=encode(sha256(convert_to(jsonb_build_array(p_event_id,archived,p_rows)::text,'UTF8')),'hex');
 if p_confirm is not null then
  if p_confirm<>signature then raise exception 'review snapshot changed'; end if;
  if n<old_n then raise exception 'shorter result snapshot; review required'; end if;
  perform public.jp_save_event_v010(event_meta,incoming);
  result:=public.jp_player_save_v590(p_event_id,p_rows);
  select exists(select 1 from public.jp_results r where r.event_id=p_event_id and r.deck_code is not null and not exists(select 1 from public.jp_decks d where d.deck_code=r.deck_code and d.total_cards=60)) into missing;
  update public.jp_events set sync_state=case when missing then 'partial' else 'complete' end,sync_error=case when missing then '仍有公開牌組待補' else null end,last_sync_at=now() where event_id=p_event_id;
  delete from public.jp_player_review_v590 where event_id=p_event_id;
  return result||jsonb_build_object('review',false,'reconciled',true,'missing_decks',missing);
 end if;
 insert into public.jp_player_review_v590(event_id,reason,old_count,new_count)
 values(p_event_id,'snapshot_mismatch',old_n,n)
 on conflict(event_id) do update set reason=excluded.reason,old_count=excluded.old_count,new_count=excluded.new_count,updated_at=now();
 return jsonb_build_object('review',true,'reason','snapshot_mismatch','old_count',old_n,'new_count',n,'old_only',old_only,'new_only',new_only,'can_apply',n>=old_n,'signature',signature);
end $$;
create or replace function public.jp_player_queue_v590()
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
 'total',(select count(*) from public.jp_events e where e.source_kind='live' and exists(select 1 from public.jp_results r where r.event_id=e.event_id)),
 'indexed',(select count(distinct event_id) from public.jp_player_history_v590),
 'review',coalesce((select jsonb_agg(jsonb_build_object('event_id',r.event_id,'title',e.title,'event_date',e.event_date,'reason',r.reason,'old_count',r.old_count,'new_count',r.new_count) order by e.event_date desc,r.event_id desc) from public.jp_player_review_v590 r join public.jp_events e using(event_id) where not exists(select 1 from public.jp_player_history_v590 h where h.event_id=r.event_id)),'[]'::jsonb),
 'pending',coalesce((select jsonb_agg(event_id order by event_date desc,event_id desc) from (
 select e.event_id,e.event_date from public.jp_events e where e.source_kind='live'
 and exists(select 1 from public.jp_results r where r.event_id=e.event_id)
 and not exists(select 1 from public.jp_player_history_v590 h where h.event_id=e.event_id)
 and not exists(select 1 from public.jp_player_review_v590 r where r.event_id=e.event_id)
 order by e.event_date desc,e.event_id desc limit 500) q),'[]'::jsonb)
 );
$$;
revoke all on function public.jp_player_review_mark_v590(bigint,text,integer),public.jp_player_review_save_v590(bigint,jsonb,text) from public,anon,authenticated;
grant execute on function public.jp_player_review_mark_v590(bigint,text,integer),public.jp_player_review_save_v590(bigint,jsonb,text) to service_role;


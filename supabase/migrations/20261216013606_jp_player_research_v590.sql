
-- Independent, service-only index for authorized public competition result snapshots.
create table public.jp_player_history_v590 (
 event_id bigint not null references public.jp_events(event_id),
 player_key text not null check (player_key ~ '^[0-9a-f]{64}$'),
 nickname text not null check (char_length(nickname) between 1 and 120),
 rank integer not null check (rank between 1 and 100000),
 points integer check (points>=0),
 deck_code text check (deck_code is null or deck_code ~ '^[A-Za-z0-9]{6}(-[A-Za-z0-9]{6}){2}$'),
 indexed_at timestamptz not null default now(),
 primary key(event_id,player_key)
);
alter table public.jp_player_history_v590 enable row level security;
revoke all on public.jp_player_history_v590 from public,anon,authenticated;
grant select,insert,delete on public.jp_player_history_v590 to service_role;
create index jp_player_history_v590_key_idx on public.jp_player_history_v590(player_key,event_id);
create or replace function public.jp_player_save_v590(p_event_id bigint,p_rows jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare n int; saved int;
begin
 if p_event_id is null or p_event_id<=0 or jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'invalid snapshot'; end if;
 n:=jsonb_array_length(p_rows);
 if n not between 1 and 64 then raise exception 'invalid snapshot count'; end if;
 perform pg_catalog.pg_advisory_xact_lock(p_event_id);
 if not exists(select 1 from public.jp_events where event_id=p_event_id and source_kind='live') then raise exception 'event not archived'; end if;
 if exists(select 1 from jsonb_array_elements(p_rows) x where
 jsonb_typeof(x->'player_id') is distinct from 'string' or coalesce(x->>'player_id','') !~ '^[0-9]{10}$'
 or jsonb_typeof(x->'name') is distinct from 'string' or char_length(btrim(coalesce(x->>'name',''))) not between 1 and 120
 or jsonb_typeof(x->'rank') is distinct from 'number' or coalesce(x->>'rank','') !~ '^[0-9]{1,6}$'
 or (x->>'rank')::int not between 1 and 100000
 or (x->>'point' is not null and (jsonb_typeof(x->'point')<>'number' or x->>'point' !~ '^[0-9]{1,9}$'))
 or (x->>'deck_id' is not null and (jsonb_typeof(x->'deck_id')<>'string' or x->>'deck_id' !~ '^[A-Za-z0-9]{6}(-[A-Za-z0-9]{6}){2}$'))
 ) then raise exception 'invalid result field'; end if;
 if (select count(distinct x->>'player_id') from jsonb_array_elements(p_rows) x)<>n then raise exception 'duplicate account'; end if;
 if exists(
 (select (x->>'rank')::int,(x->>'point')::int,x->>'deck_id' from jsonb_array_elements(p_rows) x
 except all select rank,points,deck_code from public.jp_results where event_id=p_event_id)
 union all
 (select rank,points,deck_code from public.jp_results where event_id=p_event_id
 except all select (x->>'rank')::int,(x->>'point')::int,x->>'deck_id' from jsonb_array_elements(p_rows) x)
 ) then raise exception 'official snapshot differs from archived results; no changes saved'; end if;
 delete from public.jp_player_history_v590 where event_id=p_event_id;
 insert into public.jp_player_history_v590(event_id,player_key,nickname,rank,points,deck_code)
 select p_event_id,encode(sha256(convert_to('jp:'||(x->>'player_id'),'UTF8')),'hex'),btrim(x->>'name'),(x->>'rank')::int,(x->>'point')::int,x->>'deck_id'
 from jsonb_array_elements(p_rows) x;
 get diagnostics saved=row_count;
 return jsonb_build_object('saved',saved);
end $$;
create or replace function public.jp_player_queue_v590()
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
 'total',(select count(*) from public.jp_events e where e.source_kind='live' and exists(select 1 from public.jp_results r where r.event_id=e.event_id)),
 'indexed',(select count(distinct event_id) from public.jp_player_history_v590),
 'pending',coalesce((select jsonb_agg(event_id order by event_date desc,event_id desc) from (
 select e.event_id,e.event_date from public.jp_events e where e.source_kind='live'
 and exists(select 1 from public.jp_results r where r.event_id=e.event_id)
 and not exists(select 1 from public.jp_player_history_v590 h where h.event_id=e.event_id)
 order by e.event_date desc,e.event_id desc limit 500) q),'[]'::jsonb)
 );
$$;
create or replace function public.jp_player_search_v590(p_query text,p_division text,p_type integer,p_offset integer)
returns jsonb language sql stable security invoker set search_path='' as $$
 with matched as materialized (
 select h.player_key,count(*) as entries,max(e.event_date) as latest
 from public.jp_player_history_v590 h join public.jp_events e using(event_id)
 where (p_division='' or e.division=p_division) and (p_type=0 or e.event_type=p_type)
 and (p_query='' or exists(select 1 from public.jp_player_history_v590 n where n.player_key=h.player_key and strpos(lower(n.nickname),lower(p_query))>0))
 group by h.player_key
 ), page as (
 select * from matched order by entries desc,latest desc,player_key limit 50 offset greatest(0,p_offset)
 ), display as (
 select p.*,n.nickname from page p cross join lateral (
 select h.nickname from public.jp_player_history_v590 h join public.jp_events e using(event_id)
 where h.player_key=p.player_key order by e.event_date desc,h.event_id desc limit 1) n
 )
 select jsonb_build_object('total',(select count(*) from matched),'rows',coalesce((select jsonb_agg(to_jsonb(d) order by d.entries desc,d.latest desc,d.player_key) from display d),'[]'::jsonb));
$$;
create or replace function public.jp_player_profile_v590(p_key text,p_offset integer)
returns jsonb language sql stable security invoker set search_path='' as $$
 with history as materialized (
 select h.nickname,h.rank,h.points,h.deck_code,e.event_id,e.title,e.event_date,e.division,e.event_type,
 coalesce(d.total_cards=60,false) as deck_ready
 from public.jp_player_history_v590 h join public.jp_events e using(event_id)
 left join public.jp_decks d on d.deck_code=h.deck_code where h.player_key=p_key
 ), page as (select * from history order by event_date desc,event_id desc limit 100 offset greatest(0,p_offset))
 select jsonb_build_object('total',(select count(*) from history),'rows',coalesce((select jsonb_agg(to_jsonb(p) order by p.event_date desc,p.event_id desc) from page p),'[]'::jsonb));
$$;
-- A changed archived result invalidates the independent index for that event.
create or replace function analysis_private.jp_player_invalidate_v590()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='UPDATE' then
  if (old.event_id,old.rank,old.points,old.deck_code) is not distinct from (new.event_id,new.rank,new.points,new.deck_code) then return new; end if;
  delete from public.jp_player_history_v590 where event_id=old.event_id or event_id=new.event_id;
  return new;
 elsif tg_op='DELETE' then
  delete from public.jp_player_history_v590 where event_id=old.event_id; return old;
 else
  delete from public.jp_player_history_v590 where event_id=new.event_id; return new;
 end if;
end $$;
revoke all on function analysis_private.jp_player_invalidate_v590() from public,anon,authenticated;
grant execute on function analysis_private.jp_player_invalidate_v590() to service_role;
create trigger jp_player_invalidate_v590 after insert or update or delete on public.jp_results for each row execute function analysis_private.jp_player_invalidate_v590();
revoke all on function public.jp_player_save_v590(bigint,jsonb),public.jp_player_queue_v590(),public.jp_player_search_v590(text,text,integer,integer),public.jp_player_profile_v590(text,integer) from public,anon,authenticated;
grant execute on function public.jp_player_save_v590(bigint,jsonb),public.jp_player_queue_v590(),public.jp_player_search_v590(text,text,integer,integer),public.jp_player_profile_v590(text,integer) to service_role;


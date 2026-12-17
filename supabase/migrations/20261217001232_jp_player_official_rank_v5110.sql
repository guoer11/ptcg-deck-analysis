
create table public.jp_player_rank_snapshot_v5110 (
 season integer not null check(season between 2027 and 2100),
 league text not null check(league in ('master','senior','junior')),
 captured_at timestamptz not null,
 pages integer not null check(pages between 1 and 10000),
 total_pages integer not null check(total_pages>=pages),
 source_rows integer not null check(source_rows between 1 and 200000),
 primary key(season,league)
);
create table public.jp_player_rank_v5110 (
 season integer not null,
 league text not null,
 player_key text not null,
 player_id text not null check(player_id ~ '^[0-9]{10}$' and player_key=encode(sha256(convert_to('jp:'||player_id,'UTF8')),'hex')),
 official_rank integer not null check(official_rank between 1 and 200000),
 primary key(season,league,player_key),
 foreign key(season,league) references public.jp_player_rank_snapshot_v5110(season,league)
);
alter table public.jp_player_rank_snapshot_v5110 enable row level security;
alter table public.jp_player_rank_v5110 enable row level security;
revoke all on public.jp_player_rank_snapshot_v5110,public.jp_player_rank_v5110 from public,anon,authenticated;
grant select,insert,update,delete on public.jp_player_rank_snapshot_v5110,public.jp_player_rank_v5110 to service_role;
create function public.jp_player_rank_keys_v5110() returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(k.player_key),'[]'::jsonb) from (select distinct player_key from public.jp_player_history_v590) k;
$$;
create function public.jp_player_rank_save_v5110(p_season integer,p_league text,p_pages integer,p_total_pages integer,p_source_rows integer,p_rows jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare n integer; saved integer; ts timestamptz:=clock_timestamp();
begin
 if p_season<>2027 or p_league not in ('master','senior','junior') or p_pages not between 1 and 10000 or p_total_pages not between p_pages and 10000 or p_source_rows not between (p_pages-1)*20+1 and p_pages*20 or (p_pages<p_total_pages and p_source_rows<>p_pages*20) or jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'invalid snapshot';end if;
 n:=jsonb_array_length(p_rows);
 if n>p_source_rows or exists(select 1 from jsonb_array_elements(p_rows) x where jsonb_typeof(x->'player_id') is distinct from 'string' or coalesce(x->>'player_id','') !~ '^[0-9]{10}$' or jsonb_typeof(x->'rank') is distinct from 'number' or coalesce(x->>'rank','') !~ '^[0-9]{1,6}$' or (x->>'rank')::integer not between 1 and p_source_rows) or (select count(distinct x->>'player_id') from jsonb_array_elements(p_rows) x)<>n then raise exception 'invalid rank rows';end if;
 perform pg_catalog.pg_advisory_xact_lock(5110,case p_league when 'master' then 1 when 'senior' then 2 else 3 end);
 -- Reject reduced coverage, so a short update cannot erase a broader snapshot.
 if exists(select 1 from public.jp_player_rank_snapshot_v5110 where season=p_season and league=p_league and pages>p_pages and p_pages<p_total_pages) then raise exception 'coverage would shrink';end if;
 insert into public.jp_player_rank_snapshot_v5110(season,league,captured_at,pages,total_pages,source_rows) values(p_season,p_league,ts,p_pages,p_total_pages,p_source_rows) on conflict(season,league) do update set captured_at=excluded.captured_at,pages=excluded.pages,total_pages=excluded.total_pages,source_rows=excluded.source_rows;
 delete from public.jp_player_rank_v5110 where season=p_season and league=p_league;
 insert into public.jp_player_rank_v5110(season,league,player_key,player_id,official_rank)
 select p_season,p_league,k.key,x->>'player_id',(x->>'rank')::int from jsonb_array_elements(p_rows) x cross join lateral (select encode(sha256(convert_to('jp:'||(x->>'player_id'),'UTF8')),'hex') key) k
 where exists(select 1 from public.jp_player_history_v590 h where h.player_key=k.key);
 get diagnostics saved=row_count;
 return jsonb_build_object('saved',saved,'captured_at',ts,'pages',p_pages,'total_pages',p_total_pages,'source_rows',p_source_rows);
end $$;
create function public.jp_player_rank_search_v5110(p_owner uuid,p_query text,p_division text,p_type integer,p_favorite boolean,p_offset integer,p_league text,p_sort text)
returns jsonb language sql stable security invoker set search_path='' as $$
 with matched as materialized (
 select h.player_key,count(*) as entries,max(e.event_date) as latest
 from public.jp_player_history_v590 h join public.jp_events e using(event_id)
 where (p_division='' or e.division=p_division) and (p_type=0 or e.event_type=p_type)
 and (not p_favorite or exists(select 1 from public.jp_player_favorites f where f.owner_id=p_owner and f.player_key=h.player_key))
 and (p_query='' or (p_query ~ '^[0-9]{10}$' and h.player_key=encode(sha256(convert_to('jp:'||p_query,'UTF8')),'hex')) or exists(select 1 from public.jp_player_history_v590 n where n.player_key=h.player_key and strpos(lower(n.nickname),lower(p_query))>0))
 group by h.player_key
 ), ranked as (
 select m.*,r.official_rank,coalesce(r.player_id,other.player_id) as player_id
 from matched m left join public.jp_player_rank_v5110 r on r.season=2027 and r.league=p_league and r.player_key=m.player_key
 left join lateral (select a.player_id from public.jp_player_rank_v5110 a where a.season=2027 and a.player_key=m.player_key limit 1) other on true
 ), ordered as (
 select *,row_number() over(order by case when p_sort='rank' then official_rank end asc nulls last,case when p_sort='date' then latest end desc nulls last,entries desc,latest desc,player_key) as seq from ranked
 ), page as (select * from ordered order by seq limit 50 offset greatest(0,p_offset)),
 display as (
 select p.*,n.nickname,n.deck_code,coalesce(d.total_cards=60,false) deck_ready,
 exists(select 1 from public.jp_player_favorites f where f.owner_id=p_owner and f.player_key=p.player_key) favorite
 from page p cross join lateral (
 select h.nickname,h.deck_code from public.jp_player_history_v590 h join public.jp_events e using(event_id)
 where h.player_key=p.player_key and (p_division='' or e.division=p_division) and (p_type=0 or e.event_type=p_type)
 order by e.event_date desc,h.event_id desc limit 1) n left join public.jp_decks d on d.deck_code=n.deck_code
 )
 select jsonb_build_object('total',(select count(*) from matched),'rows',coalesce((select jsonb_agg(to_jsonb(d)-'seq' order by d.seq) from display d),'[]'::jsonb),'snapshot',(select to_jsonb(s) from public.jp_player_rank_snapshot_v5110 s where s.season=2027 and s.league=p_league));
$$;
create function public.jp_player_rank_profile_v5110(p_key text) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('rankings',coalesce((select jsonb_agg(jsonb_build_object('league',r.league,'player_id',r.player_id,'official_rank',r.official_rank,'captured_at',s.captured_at) order by r.league) from public.jp_player_rank_v5110 r join public.jp_player_rank_snapshot_v5110 s using(season,league) where r.season=2027 and r.player_key=p_key),'[]'::jsonb));
$$;
create index jp_player_rank_key_v5110 on public.jp_player_rank_v5110(player_key,season);
revoke all on function public.jp_player_rank_keys_v5110(),public.jp_player_rank_save_v5110(integer,text,integer,integer,integer,jsonb),public.jp_player_rank_search_v5110(uuid,text,text,integer,boolean,integer,text,text),public.jp_player_rank_profile_v5110(text) from public,anon,authenticated;
grant execute on function public.jp_player_rank_keys_v5110(),public.jp_player_rank_save_v5110(integer,text,integer,integer,integer,jsonb),public.jp_player_rank_search_v5110(uuid,text,text,integer,boolean,integer,text,text),public.jp_player_rank_profile_v5110(text) to service_role;



alter table public.jp_player_rank_snapshot_v5110 add column refresh_next integer not null default 1 check(refresh_next between 1 and 10001),add column legacy_pages integer not null default 0 check(legacy_pages between 0 and 10000),add column oldest_captured_at timestamptz;
alter table public.jp_player_rank_v5110 add column observed_page integer check(observed_page between 1 and 10000),add column observed_at timestamptz;
update public.jp_player_rank_snapshot_v5110 set legacy_pages=pages,oldest_captured_at=captured_at;
update public.jp_player_rank_v5110 r set observed_at=s.captured_at from public.jp_player_rank_snapshot_v5110 s where r.season=s.season and r.league=s.league;
alter table public.jp_player_rank_v5110 alter column observed_at set not null;
create table public.jp_player_rank_page_v5111 (
 season integer not null,league text not null,page_no integer not null check(page_no between 1 and 10000),
 row_count integer not null check(row_count between 1 and 20),captured_at timestamptz not null,
 first_rank integer,last_rank integer,
 primary key(season,league,page_no),
 foreign key(season,league) references public.jp_player_rank_snapshot_v5110(season,league)
);
alter table public.jp_player_rank_page_v5111 enable row level security;
revoke all on public.jp_player_rank_page_v5111 from public,anon,authenticated;
grant select,insert,update,delete on public.jp_player_rank_page_v5111 to service_role;
insert into public.jp_player_rank_page_v5111(season,league,page_no,row_count,captured_at)
 select s.season,s.league,g,least(20,s.source_rows-(g-1)*20),s.captured_at from public.jp_player_rank_snapshot_v5110 s cross join lateral generate_series(1,s.pages) g;
create index jp_player_rank_observed_page_v5111 on public.jp_player_rank_v5110(season,league,observed_page);
-- Prevent a cached v5.11.0 client from replacing the accumulated snapshot.
revoke execute on function public.jp_player_rank_save_v5110(integer,text,integer,integer,integer,jsonb) from service_role;
create function public.jp_player_rank_status_v5111(p_league text) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('snapshot',(select to_jsonb(s) from public.jp_player_rank_snapshot_v5110 s where s.season=2027 and s.league=p_league),'matched',(select count(*) from public.jp_player_rank_v5110 r where r.season=2027 and r.league=p_league));
$$;
create function public.jp_player_rank_batch_v5111(p_league text,p_mode text,p_start integer,p_total integer,p_expected timestamptz,p_stats jsonb,p_rows jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare old public.jp_player_rank_snapshot_v5110%rowtype; ts timestamptz:=clock_timestamp(); n integer; finish integer; coverage integer; next_refresh integer; legacy integer; moved integer; saved integer; boundary_changed boolean:=false; prev_rank integer; first_new integer;
begin
 if p_league is null or p_league not in ('master','senior','junior') or p_mode is null or p_mode not in ('append','refresh','restart') or p_start is null or p_start not between 1 and 10000 or p_total is null or p_total not between p_start and 10000 or jsonb_typeof(p_stats) is distinct from 'array' or jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'invalid batch';end if;
 n:=jsonb_array_length(p_stats);finish:=p_start+n-1;
 if n not between 1 and 50 or finish>p_total or jsonb_array_length(p_rows)>n*20 then raise exception 'invalid range';end if;
 if exists(select 1 from jsonb_array_elements(p_stats) with ordinality as a(x,i) where jsonb_typeof(x->'page') is distinct from 'number' or (x->>'page')::integer<>p_start+i-1 or jsonb_typeof(x->'count') is distinct from 'number' or (x->>'count')::integer not between 1 and 20 or ((x->>'page')::integer<p_total and (x->>'count')::integer<>20) or jsonb_typeof(x->'first_rank') is distinct from 'number' or jsonb_typeof(x->'last_rank') is distinct from 'number' or (x->>'first_rank')::integer not between 1 and ((x->>'page')::integer-1)*20+1 or (x->>'last_rank')::integer not between (x->>'first_rank')::integer and ((x->>'page')::integer-1)*20+(x->>'count')::integer) then raise exception 'invalid page stats';end if;
 if exists(select 1 from jsonb_array_elements(p_rows) x where jsonb_typeof(x->'player_id') is distinct from 'string' or coalesce(x->>'player_id','') !~ '^[0-9]{10}$' or jsonb_typeof(x->'rank') is distinct from 'number' or jsonb_typeof(x->'page') is distinct from 'number' or (x->>'page')::integer not between p_start and finish or not exists(select 1 from jsonb_array_elements(p_stats) s where (s->>'page')::integer=(x->>'page')::integer and (x->>'rank')::integer between (s->>'first_rank')::integer and (s->>'last_rank')::integer)) or (select count(distinct x->>'player_id') from jsonb_array_elements(p_rows) x)<>jsonb_array_length(p_rows) or exists(select 1 from jsonb_array_elements(p_stats) s where (select count(*) from jsonb_array_elements(p_rows) x where x->>'page'=s->>'page')>(s->>'count')::integer) then raise exception 'invalid matched rows';end if;
 perform pg_catalog.pg_advisory_xact_lock(5110,case p_league when 'master' then 1 when 'senior' then 2 else 3 end);
 select * into old from public.jp_player_rank_snapshot_v5110 where season=2027 and league=p_league;
 if old.captured_at is distinct from p_expected then raise exception 'snapshot changed; reload status';end if;
 if (p_mode='append' and p_start<>coalesce(old.pages,0)+1) or (p_mode='refresh' and (old.pages is null or p_start<>old.refresh_next or p_start>old.pages)) or (p_mode='restart' and p_start<>1) then raise exception 'unexpected checkpoint';end if;
 -- Mixed-date page observations are not a single live ranking. Report detectable boundary movement.
 select last_rank into prev_rank from public.jp_player_rank_page_v5111 where season=2027 and league=p_league and page_no=p_start-1;
 first_new:=(p_stats->0->>'first_rank')::integer;
 boundary_changed:=coalesce(prev_rank>first_new,false);
 select count(*) into moved from public.jp_player_rank_v5110 r join jsonb_array_elements(p_rows) x on r.player_id=x->>'player_id' where r.season=2027 and r.league=p_league and r.observed_page not between p_start and finish;
 coverage:=least(p_total,greatest(coalesce(old.pages,0),finish));
 legacy:=coalesce(old.legacy_pages,0);
 next_refresh:=case when p_mode='append' then least(coalesce(old.refresh_next,1),coverage) when finish<coverage then finish+1 else 1 end;
 insert into public.jp_player_rank_snapshot_v5110(season,league,captured_at,pages,total_pages,source_rows,refresh_next,legacy_pages,oldest_captured_at)
 values(2027,p_league,ts,coverage,p_total,1,next_refresh,legacy,ts)
 on conflict(season,league) do update set captured_at=excluded.captured_at,pages=excluded.pages,total_pages=excluded.total_pages,refresh_next=excluded.refresh_next;
 delete from public.jp_player_rank_page_v5111 where season=2027 and league=p_league and page_no>p_total;
 delete from public.jp_player_rank_v5110 where season=2027 and league=p_league and (observed_page between p_start and finish or observed_page>p_total);
 -- Legacy rows had only a whole-prefix capture time, no exact page. Retain until that prefix has been refreshed.
 if legacy>0 and p_mode<>'append' and finish>=least(legacy,p_total) then
  delete from public.jp_player_rank_v5110 where season=2027 and league=p_league and observed_page is null;
  legacy:=0;
 end if;
 insert into public.jp_player_rank_page_v5111(season,league,page_no,row_count,captured_at,first_rank,last_rank)
 select 2027,p_league,(x->>'page')::integer,(x->>'count')::integer,ts,(x->>'first_rank')::integer,(x->>'last_rank')::integer from jsonb_array_elements(p_stats) x
 on conflict(season,league,page_no) do update set row_count=excluded.row_count,captured_at=excluded.captured_at,first_rank=excluded.first_rank,last_rank=excluded.last_rank;
 insert into public.jp_player_rank_v5110(season,league,player_key,player_id,official_rank,observed_page,observed_at)
 select 2027,p_league,k.key,x->>'player_id',(x->>'rank')::integer,(x->>'page')::integer,ts from jsonb_array_elements(p_rows) x cross join lateral(select encode(sha256(convert_to('jp:'||(x->>'player_id'),'UTF8')),'hex') key) k
 where exists(select 1 from public.jp_player_history_v590 h where h.player_key=k.key)
 on conflict(season,league,player_key) do update set official_rank=excluded.official_rank,observed_page=excluded.observed_page,observed_at=excluded.observed_at;
 get diagnostics saved=row_count;
 update public.jp_player_rank_snapshot_v5110 s set source_rows=(select sum(row_count)::integer from public.jp_player_rank_page_v5111 where season=2027 and league=p_league),oldest_captured_at=(select min(captured_at) from public.jp_player_rank_page_v5111 where season=2027 and league=p_league),legacy_pages=legacy where s.season=2027 and s.league=p_league;
 return public.jp_player_rank_status_v5111(p_league)||jsonb_build_object('saved',saved,'start',p_start,'end',finish,'moved',moved,'boundary_changed',boundary_changed);
end $$;
revoke all on function public.jp_player_rank_status_v5111(text),public.jp_player_rank_batch_v5111(text,text,integer,integer,timestamptz,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.jp_player_rank_status_v5111(text),public.jp_player_rank_batch_v5111(text,text,integer,integer,timestamptz,jsonb,jsonb) to service_role;
CREATE OR REPLACE FUNCTION public.jp_player_rank_search_v5110(p_owner uuid, p_query text, p_division text, p_type integer, p_favorite boolean, p_offset integer, p_league text, p_sort text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 with matched as materialized (
 select h.player_key,count(*) as entries,max(e.event_date) as latest
 from public.jp_player_history_v590 h join public.jp_events e using(event_id)
 where (p_division='' or e.division=p_division) and (p_type=0 or e.event_type=p_type)
 and (not p_favorite or exists(select 1 from public.jp_player_favorites f where f.owner_id=p_owner and f.player_key=h.player_key))
 and (p_query='' or (p_query ~ '^[0-9]{10}$' and h.player_key=encode(sha256(convert_to('jp:'||p_query,'UTF8')),'hex')) or exists(select 1 from public.jp_player_history_v590 n where n.player_key=h.player_key and strpos(lower(n.nickname),lower(p_query))>0))
 group by h.player_key
 ), ranked as (
 select m.*,r.official_rank,r.observed_at as rank_observed_at,coalesce(r.player_id,other.player_id) as player_id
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
$function$
;
CREATE OR REPLACE FUNCTION public.jp_player_rank_profile_v5110(p_key text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('rankings',coalesce((select jsonb_agg(jsonb_build_object('league',r.league,'player_id',r.player_id,'official_rank',r.official_rank,'captured_at',r.observed_at) order by r.league) from public.jp_player_rank_v5110 r join public.jp_player_rank_snapshot_v5110 s using(season,league) where r.season=2027 and r.player_key=p_key),'[]'::jsonb));
$function$
;


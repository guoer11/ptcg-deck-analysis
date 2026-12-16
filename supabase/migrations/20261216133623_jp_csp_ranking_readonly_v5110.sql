
create table public.jp_csp_ranking_v5110 (
 league text not null check(league in ('master','senior','junior')),
 player_id text not null check(player_id ~ '^[0-9]{10}$'),
 player_key text not null check(player_key=encode(sha256(convert_to('jp:'||player_id,'UTF8')),'hex')),
 nickname text not null check(char_length(btrim(nickname)) between 1 and 120),
 official_rank integer not null check(official_rank>0),
 csp integer not null check(csp>=0),
 public_profile boolean not null,
 captured_at timestamptz not null,
 primary key(league,player_id)
);
alter table public.jp_csp_ranking_v5110 enable row level security;
revoke all on public.jp_csp_ranking_v5110 from public,anon,authenticated;
grant select on public.jp_csp_ranking_v5110 to service_role;
create index jp_csp_rank_order_v5110 on public.jp_csp_ranking_v5110(league,official_rank,player_id);
create index jp_csp_player_key_v5110 on public.jp_csp_ranking_v5110(player_key);
create function public.jp_csp_list_v5110(p_owner uuid,p_league text,p_query text,p_offset integer,p_favorite boolean)
returns jsonb language sql stable security invoker set search_path='' as $$
 with matched as materialized (
 select r.* from public.jp_csp_ranking_v5110 r
 where r.league=p_league
 and (p_query='' or r.player_id=p_query or strpos(lower(r.nickname),lower(p_query))>0)
 and (not p_favorite or exists(select 1 from public.jp_player_favorites f where f.owner_id=p_owner and f.player_key=r.player_key))
 ), page as (
 select * from matched order by official_rank,player_id limit 50 offset greatest(0,p_offset)
 ), enriched as (
 select p.player_id,p.player_key,p.nickname,p.official_rank,p.csp,p.public_profile,p.captured_at,
 n.deck_code,coalesce(d.total_cards=60,false) deck_ready,
 exists(select 1 from public.jp_player_history_v590 h where h.player_key=p.player_key) has_history,
 exists(select 1 from public.jp_player_favorites f where f.owner_id=p_owner and f.player_key=p.player_key) favorite
 from page p left join lateral (
 select h.deck_code from public.jp_player_history_v590 h join public.jp_events e using(event_id)
 where h.player_key=p.player_key order by e.event_date desc,h.event_id desc limit 1
 ) n on true left join public.jp_decks d on d.deck_code=n.deck_code
 )
 select jsonb_build_object('total',(select count(*) from matched),'source_total',(select count(*) from public.jp_csp_ranking_v5110 where league=p_league),'updated_at',(select max(captured_at) from public.jp_csp_ranking_v5110 where league=p_league),'rows',coalesce((select jsonb_agg(to_jsonb(e) order by e.official_rank,e.player_id) from enriched e),'[]'::jsonb));
$$;
create function public.jp_csp_profile_v5110(p_owner uuid,p_key text)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('rankings',coalesce((select jsonb_agg(jsonb_build_object('league',r.league,'player_id',r.player_id,'official_rank',r.official_rank,'csp',r.csp,'public_profile',r.public_profile,'captured_at',r.captured_at) order by r.league) from public.jp_csp_ranking_v5110 r where r.player_key=p_key),'[]'::jsonb),'favorite',exists(select 1 from public.jp_player_favorites where owner_id=p_owner and player_key=p_key));
$$;
revoke all on function public.jp_csp_list_v5110(uuid,text,text,integer,boolean),public.jp_csp_profile_v5110(uuid,text) from public,anon,authenticated;
grant execute on function public.jp_csp_list_v5110(uuid,text,text,integer,boolean),public.jp_csp_profile_v5110(uuid,text) to service_role;


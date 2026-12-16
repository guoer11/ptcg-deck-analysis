
create table public.jp_player_favorites (
 owner_id uuid not null references auth.users(id) on delete cascade,
 player_key text not null check(player_key ~ '^[0-9a-f]{64}$'),
 created_at timestamptz not null default now(),
 primary key(owner_id,player_key)
);
alter table public.jp_player_favorites enable row level security;
revoke all on public.jp_player_favorites from public,anon,authenticated;
grant select,insert,delete on public.jp_player_favorites to service_role;
create function public.jp_player_favorite_v5100(p_owner uuid,p_key text,p_save boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if p_owner is null or p_key is null or p_key !~ '^[0-9a-f]{64}$' or p_save is null then raise exception 'invalid favorite';end if;
 if p_save then
  if not exists(select 1 from public.jp_player_history_v590 where player_key=p_key) then raise exception 'unknown player';end if;
  insert into public.jp_player_favorites(owner_id,player_key) values(p_owner,p_key) on conflict do nothing;
 else
  delete from public.jp_player_favorites where owner_id=p_owner and player_key=p_key;
 end if;
 return jsonb_build_object('favorite',p_save);
end $$;
create function public.jp_player_search_v5100(p_owner uuid,p_query text,p_division text,p_type integer,p_favorite boolean,p_offset integer)
returns jsonb language sql stable security invoker set search_path='' as $$
 with matched as materialized (
 select h.player_key,count(*) as entries,max(e.event_date) as latest
 from public.jp_player_history_v590 h join public.jp_events e using(event_id)
 where (p_division='' or e.division=p_division) and (p_type=0 or e.event_type=p_type)
 and (not p_favorite or exists(select 1 from public.jp_player_favorites f where f.owner_id=p_owner and f.player_key=h.player_key))
 and (p_query='' or exists(select 1 from public.jp_player_history_v590 n where n.player_key=h.player_key and strpos(lower(n.nickname),lower(p_query))>0))
 group by h.player_key
 ), page as (
 select * from matched order by entries desc,latest desc,player_key limit 50 offset greatest(0,p_offset)
 ), display as (
 select p.*,n.nickname,n.deck_code,coalesce(d.total_cards=60,false) as deck_ready,
 exists(select 1 from public.jp_player_favorites f where f.owner_id=p_owner and f.player_key=p.player_key) as favorite
 from page p cross join lateral (
 select h.nickname,h.deck_code from public.jp_player_history_v590 h join public.jp_events e using(event_id)
 where h.player_key=p.player_key and (p_division='' or e.division=p_division) and (p_type=0 or e.event_type=p_type)
 order by e.event_date desc,h.event_id desc limit 1) n
 left join public.jp_decks d on d.deck_code=n.deck_code
 )
 select jsonb_build_object('total',(select count(*) from matched),'rows',coalesce((select jsonb_agg(to_jsonb(d) order by d.entries desc,d.latest desc,d.player_key) from display d),'[]'::jsonb));
$$;
create function public.jp_player_profile_v5100(p_owner uuid,p_key text,p_offset integer)
returns jsonb language sql stable security invoker set search_path='' as $$
 select public.jp_player_profile_v590(p_key,p_offset)||jsonb_build_object('favorite',exists(select 1 from public.jp_player_favorites where owner_id=p_owner and player_key=p_key));
$$;
revoke all on function public.jp_player_favorite_v5100(uuid,text,boolean),public.jp_player_search_v5100(uuid,text,text,integer,boolean,integer),public.jp_player_profile_v5100(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.jp_player_favorite_v5100(uuid,text,boolean),public.jp_player_search_v5100(uuid,text,text,integer,boolean,integer),public.jp_player_profile_v5100(uuid,text,integer) to service_role;


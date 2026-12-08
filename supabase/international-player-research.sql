create table public.intl_player_favorites (
 owner_id uuid not null references auth.users(id) on delete cascade,
 player_id bigint not null check(player_id between 1 and 999999999),
 note text not null default '' check(char_length(note)<=500),
 seen_event text not null default '' check(char_length(seen_event)<=40),
 created_at timestamptz not null default now(),
 primary key(owner_id,player_id)
);
alter table public.intl_player_favorites enable row level security;
revoke all on public.intl_player_favorites from public,anon,authenticated;
grant select,insert,update,delete on public.intl_player_favorites to service_role;
create view public.intl_player_history_v410 with (security_invoker=true) as
with tournaments as (select e from public.intl_labs_cache c cross join lateral jsonb_array_elements(case when c.cache_key='tournaments' and jsonb_typeof(c.payload)='array' then c.payload else '[]'::jsonb end) e)
select split_part(c.cache_key,':',1)::int as event_id,split_part(c.cache_key,':',2) as division, (s->>'player_id')::bigint as player_id,s as standing,
 coalesce(t.e,jsonb_build_object('id',split_part(c.cache_key,':',1)::int,'city',d.payload->>'city','country',d.payload->>'country','type',d.payload->>'type','date',d.payload->>'date','season',d.payload->'season')) as event,
 coalesce(t.e->>'utc_start','') as event_date
from public.intl_labs_cache c
cross join lateral jsonb_array_elements(case when c.cache_key ~ '^[0-9]+:(JR|SR|MA):standings$' and jsonb_typeof(c.payload)='array' then c.payload else '[]'::jsonb end) s
left join tournaments t on t.e->>'id'=split_part(c.cache_key,':',1)
left join public.intl_labs_cache d on d.cache_key=split_part(c.cache_key,':',1)||':'||split_part(c.cache_key,':',2)||':details'
where c.cache_key ~ '^[0-9]+:(JR|SR|MA):standings$' and coalesce(s->>'player_id','') ~ '^[1-9][0-9]{0,8}$';
revoke all on public.intl_player_history_v410 from public,anon,authenticated;
grant select on public.intl_player_history_v410 to service_role;
create function public.intl_player_search_v410(p_owner uuid,p_query text,p_div text,p_country text,p_fav boolean,p_offset integer) returns jsonb language sql stable security invoker set search_path='' as $$
with h as materialized (select * from public.intl_player_history_v410),
eligible as (select distinct h.player_id from h left join public.intl_player_favorites f on f.owner_id=p_owner and f.player_id=h.player_id where (not p_fav or f.player_id is not null) and (p_div='' or h.division=p_div) and (p_country='' or h.standing->>'country'=p_country) and (p_query='' or position(lower(p_query) in lower(coalesce(h.standing->>'name','')))>0 or h.player_id::text=p_query)),
ranked as (select h.*,count(*) over(partition by h.player_id) as events,row_number() over(partition by h.player_id order by h.event_date desc,h.event_id desc,h.division) as rn from h join eligible e using(player_id)),
page as (select r.player_id,r.standing,r.event,r.division,r.events,r.event_id,r.event_date,f.player_id is not null as favorite,coalesce(f.note,'') as note, f.player_id is not null and coalesce(f.seen_event,'')<>r.event_id::text||':'||r.division as has_new
from ranked r left join public.intl_player_favorites f on f.owner_id=p_owner and f.player_id=r.player_id where r.rn=1 order by r.event_date desc,r.event_id desc,r.player_id limit 50 offset greatest(0,p_offset))
select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(page) order by event_date desc,event_id desc,player_id) from page),'[]'::jsonb),'total',(select count(*) from eligible),'covered_groups',(select count(distinct (event_id,division)) from h));
$$;
create function public.intl_player_profile_v410(p_owner uuid,p_player bigint) returns jsonb language sql stable security invoker set search_path='' as $$
select jsonb_build_object('history',coalesce((select jsonb_agg(to_jsonb(h) order by event_date desc,event_id desc,division) from public.intl_player_history_v410 h where player_id=p_player),'[]'::jsonb),'favorite',(select jsonb_build_object('note',note,'seen_event',seen_event) from public.intl_player_favorites where owner_id=p_owner and player_id=p_player));
$$;
create function public.intl_player_favorite_v410(p_owner uuid,p_player bigint,p_op text,p_note text,p_seen text) returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if p_op='remove' then delete from public.intl_player_favorites where owner_id=p_owner and player_id=p_player;
 elsif p_op='save' then
 if not exists(select 1 from public.intl_player_history_v410 where player_id=p_player) then raise exception 'Unknown player'; end if;
 insert into public.intl_player_favorites(owner_id,player_id,note,seen_event) values(p_owner,p_player,p_note,p_seen) on conflict(owner_id,player_id) do update set note=excluded.note,seen_event=excluded.seen_event;
 elsif p_op='seen' then update public.intl_player_favorites set seen_event=p_seen where owner_id=p_owner and player_id=p_player;
 else raise exception 'Invalid operation'; end if;
 return jsonb_build_object('ok',true);
end;$$;
revoke all on function public.intl_player_search_v410(uuid,text,text,text,boolean,integer),public.intl_player_profile_v410(uuid,bigint),public.intl_player_favorite_v410(uuid,bigint,text,text,text) from public,anon,authenticated;
grant execute on function public.intl_player_search_v410(uuid,text,text,text,boolean,integer),public.intl_player_profile_v410(uuid,bigint),public.intl_player_favorite_v410(uuid,bigint,text,text,text) to service_role;

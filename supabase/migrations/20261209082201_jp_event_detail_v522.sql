-- One read-only snapshot for an already-authorized Japanese event.
create function public.jp_event_detail_v522(p_event_id bigint)
returns jsonb language sql stable security invoker set search_path='' as $$
with ev as materialized (
 select * from public.jp_events where event_id=p_event_id
), results as materialized (
 select result_no,rank,points,deck_code from public.jp_results where event_id=p_event_id and exists(select 1 from ev)
), codes as materialized (
 select distinct deck_code from results where deck_code ~ '^[A-Za-z0-9]{6}(-[A-Za-z0-9]{6}){2}$'
), decks as materialized (
 select d.deck_code,d.cards,d.total_cards,d.updated_at from public.jp_decks d join codes c on c.deck_code=d.deck_code
)
select jsonb_build_object(
 'event',to_jsonb(e),
 'results',coalesce((select jsonb_agg(to_jsonb(r) order by r.result_no) from results r),'[]'::jsonb),
 'decks',coalesce((select jsonb_agg(to_jsonb(d) order by d.deck_code) from decks d),'[]'::jsonb),
 'missing',coalesce((select jsonb_agg(c.deck_code order by c.first_result) from (select r.deck_code,min(r.result_no) as first_result from results r join codes k on k.deck_code=r.deck_code where not exists(select 1 from decks d where d.deck_code=r.deck_code) group by r.deck_code) c),'[]'::jsonb),
 'unpublished',(select count(*) from results r where r.deck_code is null or r.deck_code='')
) from ev e;
$$;
revoke all on function public.jp_event_detail_v522(bigint) from public,anon,authenticated;
grant execute on function public.jp_event_detail_v522(bigint) to service_role;

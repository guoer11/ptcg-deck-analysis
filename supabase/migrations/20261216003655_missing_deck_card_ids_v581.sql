-- Read-only queue of official Japanese card IDs used in archived decks but absent from the catalog.
create or replace function public.research_missing_deck_card_ids_v581()
returns table(card_id text, name text, deck_count bigint)
language sql stable security invoker set search_path='' as $$
 with missing as (
   select x->>'card_id' as id, x->>'name_jp' as card_name
   from public.jp_decks d
   cross join lateral jsonb_array_elements(d.cards) x
   where x->>'card_id' ~ '^[0-9]{1,10}$'
     and not exists (select 1 from public.jp_card_catalog c where c.card_id=x->>'card_id')
 )
 select id,min(card_name),count(*) from missing
 group by id order by count(*) desc,id limit 500;
$$;
revoke all on function public.research_missing_deck_card_ids_v581() from public,anon,authenticated;
grant execute on function public.research_missing_deck_card_ids_v581() to service_role;

-- Reuse the same refreshed mapping tables as the deck browser.
-- Keep the live classification view, aggregation and existing function grants.
do $patch$
declare
  src text := pg_get_functiondef('public.research_deck_usage_v290(text,text,integer,date,date,integer,text,boolean)'::regprocedure);
begin
  if not exists (select 1 from public.card_name_by_name_cache_v501)
     or not exists (select 1 from public.card_name_mapping_cache_v501) then
    raise exception 'Card mapping cache is not populated';
  end if;
  if position('from public.card_name_by_name_cache_v501)' in src)>0 and position('from public.card_name_mapping_cache_v501)' in src)>0 then return; end if;
  if position('from public.card_name_by_name)' in src)=0 or position('from public.card_name_mapping)' in src)=0 then
    raise exception 'Unexpected research_deck_usage_v290 definition';
  end if;
  execute replace(replace(src,'from public.card_name_by_name)','from public.card_name_by_name_cache_v501)'),
    'from public.card_name_mapping)','from public.card_name_mapping_cache_v501)');
end
$patch$;

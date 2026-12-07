alter table public.card_catalog_sync add column if not exists quick_baseline jsonb, add column if not exists quick_checked_at timestamptz;
create function public.catalog_tw_compare_v2140(p_ids text[]) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('total',cardinality(p_ids),'missing',coalesce((select jsonb_agg(id order by id) from unnest(p_ids) id where not exists(select 1 from public.tw_card_catalog c where c.card_id=id)),'[]'::jsonb))
 where cardinality(p_ids) between 100 and 30000
 and not exists(select 1 from unnest(p_ids) id where id is null or id !~ '^[0-9]{1,10}$')
 and cardinality(p_ids)=(select count(distinct id) from unnest(p_ids) id);
$$;
revoke all on function public.catalog_tw_compare_v2140(text[]) from public,anon,authenticated;
grant execute on function public.catalog_tw_compare_v2140(text[]) to service_role;
notify pgrst,'reload schema';

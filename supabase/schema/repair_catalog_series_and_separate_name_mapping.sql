alter table public.tw_card_catalog add column if not exists product_name text, add column if not exists series_checked boolean not null default false;
create or replace view public.card_name_by_name with (security_invoker=true) as
select j.name as jp_name,min(t.name) as zh_name from public.jp_card_catalog j join public.tw_card_catalog t on j.set_code=t.set_code and j.collector_number=t.collector_number and j.hp is not distinct from t.hp and lower(j.illustrator)=lower(t.illustrator)
where j.set_code<>'' and j.collector_number<>'' and j.illustrator is not null and t.illustrator is not null group by j.name having count(distinct t.name)=1;
create or replace view public.card_catalog_repair_pending with (security_invoker=true) as select t.card_id,t.name,t.set_code from public.tw_card_catalog t where not t.series_checked and (t.set_code='' or not exists(select 1 from public.jp_card_catalog j where j.set_code=t.set_code) or t.collector_number='' or t.illustrator is null);
revoke all on public.card_catalog_repair_pending from public,anon,authenticated;
grant select on public.card_catalog_repair_pending to service_role;
revoke all on public.card_name_by_name from public,anon,authenticated;
grant select on public.card_name_by_name to service_role;

CREATE OR REPLACE FUNCTION public.research_sync_environments_v1110(p_market text, p_products jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare added_products integer:=0; added_envs jsonb:='[]'::jsonb; latest date;
begin
 if p_market not in ('JP','TW') or jsonb_typeof(p_products)<>'array' or jsonb_array_length(p_products)>20 then raise exception 'invalid product sync'; end if;
 lock table public.research_environment in share row exclusive mode;
 select max(effective_from) into latest from public.research_environment where market_code=p_market;
 insert into public.catalog_product as existing(market_code,language_code,source_system,source_product_id,series_code,product_name,product_kind,release_date,source_url)
 select p_market,case when p_market='JP' then 'ja' else 'zh-TW' end,'official',p.code,p.code,p.label,'expansion',p.release_date,p.source_url
 from jsonb_to_recordset(p_products) as p(code text,label text,release_date date,source_url text)
 where p.code ~ '^[A-Z]{1,4}[0-9]{1,3}[A-Z]?$' and length(p.label) between 1 and 200
 and (case when p_market='JP' then p.label ~ '^(強化)?拡張パック[[:space:]]*「[^」]+」$|^ハイクラスパック[[:space:]]*「[^」]+」$' else p.label ~ '^(強化|高級)?擴充包[[:space:]]*「[^」]+」$' end)
 and ((p_market='TW' and p.release_date is null) or p.release_date between date '2025-08-01' and ((now() at time zone 'Asia/Tokyo')::date+366))
 and p.source_url=case when p_market='JP' then 'https://www.pokemon-card.com/ex/'||lower(p.code)||'/' else 'https://asia.pokemon-card.com/tw/archive/special/card/'||lower(p.code)||'/' end
 on conflict (market_code,language_code,source_system,source_product_id) do update set release_date=excluded.release_date,product_name=excluded.product_name,source_url=excluded.source_url where existing.release_date is null and excluded.release_date is not null;
 get diagnostics added_products=row_count;
 with candidates as (
 select p.series_code,p.product_name,p.release_date,p.source_url
 from public.catalog_product p
 where p.market_code=p_market and p.source_system='official' and p.language_code=case when p_market='JP' then 'ja' else 'zh-TW' end
 and p.series_code ~ '^[A-Z]{1,4}[0-9]{1,3}[A-Z]?$'
 and (case when p_market='JP' then p.product_name ~ '^(強化)?拡張パック[[:space:]]*「[^」]+」$|^ハイクラスパック[[:space:]]*「[^」]+」$' else p.product_name ~ '^(強化|高級)?擴充包[[:space:]]*「[^」]+」$' end)
 and p.release_date>coalesce(latest,date '2025-07-31') and p.release_date<=((now() at time zone 'Asia/Tokyo')::date+366)
 and not exists(select 1 from public.research_environment e where e.market_code=p_market and upper(p.series_code)=any(string_to_array(upper(coalesce(e.series_code,'')),'+')))
 ), grouped as (
 select release_date,string_agg(product_name,'／' order by series_code) label,string_agg(series_code,'+' order by series_code) series,min(source_url) source_url from candidates group by release_date
 ), ins as (
 insert into public.research_environment(market_code,effective_from,label,series_code,source_url)
 select p_market,release_date,label,series,source_url from grouped where length(label)<=200 and length(series)<=40
 on conflict(market_code,effective_from) do nothing returning effective_from,label,series_code
 ) select coalesce(jsonb_agg(to_jsonb(ins) order by effective_from),'[]'::jsonb) into added_envs from ins;
 return jsonb_build_object('products_added',added_products,'environments_added',added_envs);
end;
$function$;
revoke all on function public.research_sync_environments_v1110(text,jsonb) from public,anon,authenticated;
grant execute on function public.research_sync_environments_v1110(text,jsonb) to service_role;
notify pgrst,'reload schema';

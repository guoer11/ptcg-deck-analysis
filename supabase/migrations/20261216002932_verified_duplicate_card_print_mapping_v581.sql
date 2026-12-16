-- Allow duplicate TW records only when the entire strict candidate group
-- is verified as the same card. Preserve the existing verified overrides,
-- relaxed fallback, view permissions and output columns.
do $patch$
declare
  src text := pg_get_viewdef('public.card_name_mapping'::regclass,true);
  old_count constant text := 'count(*) OVER (PARTITION BY j.card_id) AS n';
  old_filter constant text := 'WHERE strict.n = 1';
  new_count constant text := $expr$count(*) OVER (PARTITION BY j.card_id) AS n,
                    row_number() OVER (PARTITION BY j.card_id ORDER BY
                      CASE WHEN t.card_id ~ '^[0-9]{1,10}$' THEN t.card_id::bigint END DESC NULLS LAST,
                      t.card_id DESC) AS duplicate_pick,
                    (min(t.name) OVER (PARTITION BY j.card_id) = max(t.name) OVER (PARTITION BY j.card_id)
                     AND min(t.effect_key) OVER (PARTITION BY j.card_id) = max(t.effect_key) OVER (PARTITION BY j.card_id)
                     AND bool_and(coalesce(j.gameplay->>'complete' = 'true'
                       AND t.gameplay->>'complete' = 'true'
                       AND t.name <> '' AND t.effect_key IS NOT NULL
                       AND t.image_url ~ '^https://asia\.pokemon-card\.com/tw/card-img/[A-Za-z0-9_.%-]+\.(png|jpg|jpeg)$', false))
                       OVER (PARTITION BY j.card_id)) AS duplicate_verified$expr$;
begin
  if position('duplicate_verified' in src)>0 then return; end if;
  if position(old_count in src)=0 or position(old_filter in src)=0
     or (length(src)-length(replace(src,old_count,'')))/length(old_count)<>1
     or (length(src)-length(replace(src,old_filter,'')))/length(old_filter)<>1 then
    raise exception 'Unexpected mapping view definition; refusing automatic patch';
  end if;
  src := replace(replace(src,old_count,new_count),old_filter,
    'WHERE strict.n = 1 OR (strict.duplicate_verified AND strict.duplicate_pick = 1)');
  execute 'CREATE OR REPLACE VIEW public.card_name_mapping WITH (security_invoker=true) AS ' || src;
  if (select count(*) from public.card_name_mapping where jp_card_id='48801' and tw_card_id='18221')<>1 then
    raise exception 'Yex exact mapping validation failed';
  end if;
  -- Force existing cache's normal atomic refresh, without changing its grants.
  update analysis_private.card_mapping_cache_state_v501 set generation=generation+1 where singleton;
end
$patch$;


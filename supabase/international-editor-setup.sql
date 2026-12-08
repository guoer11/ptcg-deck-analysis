alter table public.personal_decks drop constraint personal_decks_source_market_check;
alter table public.personal_decks add constraint personal_decks_source_market_check check(source_market in ('JP','TW','EN'));
alter table public.personal_decks add column source_cards jsonb;
alter table public.personal_decks add constraint personal_decks_source_cards_check check(source_cards is null or (jsonb_typeof(source_cards)='array' and octet_length(source_cards::text)<=100000 and jsonb_array_length(source_cards)<=120));
create function public.intl_editor_jp_prints(p_prints jsonb,p_energy text default null) returns jsonb language sql stable security invoker set search_path='' as $$
 with matches as (select distinct j.card_id,j.name,j.set_code,j.collector_number,j.image_url,j.effect_key,exists(select 1 from public.card_name_mapping m where m.jp_card_id=j.card_id) mapped from public.jp_card_catalog j where (p_energy is not null and public.standard_energy_type_v220(j.name)=p_energy) or exists(select 1 from jsonb_array_elements(p_prints) p where upper(j.set_code)=upper(p->>'set') and regexp_replace(split_part(j.collector_number,'/',1),'^0+(?=[0-9])','')=p->>'number'))
 select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from (select * from matches order by mapped desc,card_id::bigint desc limit 8) t;
$$;
create function public.intl_editor_jp_anchors(p_market text,p_id text) returns jsonb language sql stable security invoker set search_path='' as $$
 with src as (select * from public.tw_card_catalog where card_id=p_id and p_market='TW'), candidates as (select j.card_id,j.name,j.set_code,j.collector_number,j.image_url,j.effect_key,0 priority from public.jp_card_catalog j where p_market='JP' and j.card_id=p_id union select j.card_id,j.name,j.set_code,j.collector_number,j.image_url,j.effect_key,case when t.card_id=s.card_id then 0 else 1 end from src s join public.tw_card_catalog t on t.card_id=s.card_id or (s.effect_key is not null and t.effect_key=s.effect_key and t.name=s.name) join public.card_name_mapping m on m.tw_card_id=t.card_id join public.jp_card_catalog j on j.card_id=m.jp_card_id union select j.card_id,j.name,j.set_code,j.collector_number,j.image_url,j.effect_key,2 from src s join public.jp_card_catalog j on public.standard_energy_type_v220(s.name) is not null and public.standard_energy_type_v220(j.name)=public.standard_energy_type_v220(s.name))
 select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from (select * from candidates order by priority,card_id::bigint desc limit 5) t;
$$;
revoke all on function public.intl_editor_jp_prints(jsonb,text),public.intl_editor_jp_anchors(text,text) from public,anon,authenticated;
grant execute on function public.intl_editor_jp_prints(jsonb,text),public.intl_editor_jp_anchors(text,text) to service_role;

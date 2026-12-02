alter table public.research_deck_type add column if not exists secondary_image_url text;
create or replace function public.research_rule_save_v140(p_key text,p_label text,p_parent text,p_image_market text,p_image_id text,p_priority integer,p_enabled boolean,p_required jsonb,p_excluded jsonb,p_secondary_market text,p_secondary_id text) returns jsonb language plpgsql set search_path to '' as $$
declare result jsonb; img text;
begin
 if p_secondary_market is null or p_secondary_market not in ('KEEP','NONE','JP','TW') then raise exception 'invalid secondary image market';end if;
 if p_secondary_market in ('JP','TW') then
  if p_secondary_id is null then raise exception 'missing secondary image id';end if;
  if p_secondary_market='JP' then select image_url into img from public.jp_card_catalog where card_id=p_secondary_id;
  else select image_url into img from public.tw_card_catalog where card_id=p_secondary_id;end if;
  if img is null then raise exception 'secondary image unavailable';end if;
 elsif p_secondary_id is not null then raise exception 'invalid secondary image id';end if;
 result:=public.research_rule_save(p_key,p_label,p_parent,p_image_market,p_image_id,p_priority,p_enabled,p_required,p_excluded);
 if p_secondary_market<>'KEEP' then update public.research_deck_type set secondary_image_url=img where key=p_key;end if;
 return result;
end $$;
revoke all on function public.research_rule_save_v140(text,text,text,text,text,integer,boolean,jsonb,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.research_rule_save_v140(text,text,text,text,text,integer,boolean,jsonb,jsonb,text,text) to service_role;
notify pgrst,'reload schema';

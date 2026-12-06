CREATE OR REPLACE FUNCTION public.research_tier_family_save_v290(p_key text, p_label text, p_members text[], p_image text, p_secondary text, p_delete boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if p_key is null or p_key !~ '^tf-[a-f0-9-]{36}$' then raise exception 'Invalid family key'; end if;
 lock table public.research_tier_family,public.research_tier_family_member in share row exclusive mode;
 if p_delete then delete from public.research_tier_family where key=p_key;return jsonb_build_object('ok',true);end if;
 if p_label is null or length(btrim(p_label)) not between 1 and 80 or coalesce(cardinality(p_members),0)<1 or cardinality(p_members)>100 then raise exception 'Invalid family';end if;
 if exists(select 1 from unnest(p_members) k where k in ('unknown','mixed','pending') or not exists(select 1 from public.research_deck_type t where t.key=k and not t.retired and t.parent_key is null)) then raise exception 'Invalid member';end if;
 if exists(select 1 from public.research_tier_family_member m where m.group_key=any(p_members) and m.family_key<>p_key) then raise exception 'Member already assigned';end if;
 if exists(select 1 from unnest(array[p_image,p_secondary]) img where img is not null and not exists(select 1 from public.research_deck_type t where img in (t.image_url,t.secondary_image_url)) and not exists(select 1 from public.jp_card_catalog j where j.image_url=img) and not exists(select 1 from public.tw_card_catalog t where t.image_url=img) and not exists(select 1 from public.research_tier_family f where f.key=p_key and img in (f.image_url,f.secondary_image_url))) then raise exception 'Invalid artwork';end if;
 insert into public.research_tier_family(key,label,image_url,secondary_image_url) values(p_key,btrim(p_label),p_image,p_secondary) on conflict(key) do update set label=excluded.label,image_url=excluded.image_url,secondary_image_url=excluded.secondary_image_url;
 delete from public.research_tier_family_member where family_key=p_key;
 insert into public.research_tier_family_member(group_key,family_key) select distinct k,p_key from unnest(p_members) k;
 return jsonb_build_object('ok',true);
end $function$
;

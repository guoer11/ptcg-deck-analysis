-- Reversible deletion of categories, including built-in rules. Never delete archived decks.
alter table public.research_deck_type add column retired boolean not null default false;
create or replace function public.research_rule_save(p_key text,p_label text,p_parent text,p_image_market text,p_image_id text,p_priority integer,p_enabled boolean,p_required jsonb,p_excluded jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare old_parent text; present boolean; img text; cond jsonb; item text; typ text; n integer;
begin
 lock table public.research_deck_type in share row exclusive mode;
 if exists(select 1 from public.research_deck_type where key=p_key and retired) then raise exception 'restore deleted category before editing';end if;
 if p_key is null or p_key !~ '^[a-z0-9-]{1,40}$' or p_key in ('mixed','unknown','pending') or p_label is null or length(trim(p_label)) not between 1 and 80 or p_priority not between 0 and 10000 or p_enabled is null then raise exception 'invalid rule';end if;
 select parent_key,true into old_parent,present from public.research_deck_type where key=p_key;
 if coalesce(present,false) and old_parent is distinct from p_parent then raise exception 'existing parent cannot change';end if;
 if p_parent is not null and (p_parent=p_key or not exists(select 1 from public.research_deck_type where key=p_parent and parent_key is null and not retired)) then raise exception 'invalid parent';end if;
 if jsonb_typeof(p_required) is distinct from 'array' or jsonb_typeof(p_excluded) is distinct from 'array' or jsonb_array_length(p_required) not between 1 and 20 or jsonb_array_length(p_excluded)>20 then raise exception 'invalid conditions';end if;
 for cond in select value from jsonb_array_elements(p_required||p_excluded) loop
  typ:=cond->>'kind';item:=cond->>'value';
  if typ is null or typ not in ('name','print') or item is null or length(item) not between 1 and 160 or coalesce(cond->>'min','') !~ '^[0-9]{1,2}$' then raise exception 'invalid condition';end if;
  n:=(cond->>'min')::int;if n not between 1 and 60 then raise exception 'invalid quantity';end if;
  if typ='name' and not exists(select 1 from public.jp_card_catalog where name=item) and not exists(select 1 from public.jp_decks d cross join lateral jsonb_array_elements(d.cards) x where x->>'name_jp'=item) then raise exception 'unknown Japanese card name';end if;
  if typ='print' and not exists(select 1 from public.jp_card_catalog where card_id=item) and not exists(select 1 from public.jp_decks d cross join lateral jsonb_array_elements(d.cards) x where x->>'card_id'=item) then raise exception 'unknown Japanese card id';end if;
 end loop;
 if p_image_id is not null then
  if p_image_market='JP' then select image_url into img from public.jp_card_catalog where card_id=p_image_id;
  elsif p_image_market='TW' then select image_url into img from public.tw_card_catalog where card_id=p_image_id;
  else raise exception 'invalid image market';end if;
  if img is null then raise exception 'image unavailable';end if;
 elsif p_image_market='KEEP' then select image_url into img from public.research_deck_type where key=p_key;
 end if;
 insert into public.research_deck_type(key,label,parent_key,image_url) values(p_key,trim(p_label),p_parent,img) on conflict(key) do update set label=excluded.label,image_url=excluded.image_url;
 insert into public.research_deck_rule(key,enabled,priority,required,excluded) values(p_key,p_enabled,p_priority,p_required,p_excluded) on conflict(key) do update set enabled=excluded.enabled,priority=excluded.priority,required=excluded.required,excluded=excluded.excluded;
 return jsonb_build_object('key',p_key);
end $$;

create or replace function public.research_override_save(p_deck text,p_key text) returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 lock table public.research_deck_type in share row exclusive mode;
 if p_key is not null and not exists(select 1 from public.research_deck_type where key=p_key and not retired) then raise exception 'category unavailable';end if;
 if not exists(select 1 from public.jp_decks where deck_code=p_deck and total_cards=60) then raise exception 'unknown deck';end if;
 if p_key is null then delete from public.research_deck_override where deck_code=p_deck;
 else insert into public.research_deck_override(deck_code,key) values(p_deck,p_key) on conflict(deck_code) do update set key=excluded.key;end if;
 return jsonb_build_object('deck_code',p_deck,'key',p_key);
end $$;

create or replace view public.research_deck_classified with(security_invoker=true) as
with used_decks as materialized(select deck_code,cards from public.jp_decks where total_cards=60),
raw as materialized(select d.deck_code,x->>'name_jp' jp,x->>'card_id' card_id,x->>'category' category,(x->>'count')::int copies,x->>'image_url' image from used_decks d cross join lateral jsonb_array_elements(d.cards) x),
names as materialized(select deck_code,jp,sum(copies)::int copies,min(image) image from raw where category='pke' group by deck_code,jp),
all_counts as materialized(select deck_code,kind,value,sum(copies)::int copies from (select deck_code,'name'::text kind,jp value,copies from raw union all select deck_code,'print',card_id,copies from raw) x where value is not null group by deck_code,kind,value),
counts as materialized(select deck_code,jsonb_object_agg(kind||':'||value,copies) counts from all_counts group by deck_code),
custom as materialized(
 select d.deck_code,r.key,t.label,r.priority score,t.image_url image
 from counts d cross join public.research_deck_rule r join public.research_deck_type t on t.key=r.key
 where not t.retired and r.enabled and not exists(select 1 from jsonb_array_elements(r.required) x where coalesce((d.counts->>((x->>'kind')||':'||(x->>'value')))::int,0)<(x->>'min')::int)
 and not exists(select 1 from jsonb_array_elements(r.excluded) x where coalesce((d.counts->>((x->>'kind')||':'||(x->>'value')))::int,0)>=(x->>'min')::int)
), builtin as materialized(
 select n.deck_code,r.key,t.label,n.copies*3+coalesce(b.copies,0)+coalesce(s.copies,0) score,coalesce(t.image_url,n.image) image
 from names n join public.research_builtin_deck_rules r on r.jp=n.jp join public.research_deck_type t on t.key=r.key
 left join names b on b.deck_code=n.deck_code and b.jp=r.base left join names s on s.deck_code=n.deck_code and s.jp=r.stage
 where not t.retired and n.copies>=r.min_copies and (r.base is null or coalesce(b.copies,0)>0)
), candidates as (
 select *, 'custom'::text method,1 tier from custom union all select *,'builtin',0 from builtin
), ranked as materialized(
 select *,dense_rank() over(partition by deck_code order by tier desc,score desc) pos from candidates
), chosen as (
 select deck_code,case when count(*)=1 then min(key) else 'mixed' end key,case when count(*)=1 then min(image) end image,
 case when count(*)>1 then 'tie' else min(method) end method
 from ranked where pos=1 group by deck_code
), diagnostics as (
 select deck_code,jsonb_agg(jsonb_build_object('key',key,'label',label,'score',score,'method',method,'top',pos=1) order by tier desc,score desc,key) candidates from ranked group by deck_code
), resolved as (
 select d.deck_code,coalesce(o.key,c.key,'unknown') leaf_key,case when o.key is not null then 'manual' else coalesce(c.method,'unknown') end method,
 coalesce(z.candidates,'[]'::jsonb) candidates,case when o.key is null then c.image end fallback_image
 from used_decks d left join chosen c using(deck_code) left join diagnostics z using(deck_code) left join (select o.* from public.research_deck_override o join public.research_deck_type t on t.key=o.key where not t.retired) o using(deck_code)
)
select r.deck_code,r.leaf_key,coalesce(t.label,case when r.leaf_key='mixed' then '混合構築／待確認' else '尚未分類' end) leaf_label,
 coalesce(t.parent_key,r.leaf_key) group_key,coalesce(parent.label,t.label,case when r.leaf_key='mixed' then '混合構築／待確認' else '尚未分類' end) group_label,
 coalesce(parent.image_url,t.image_url,r.fallback_image) image,r.method,r.candidates
from resolved r left join public.research_deck_type t on t.key=r.leaf_key left join public.research_deck_type parent on parent.key=t.parent_key;


create function public.research_rule_retire(p_key text,p_retired boolean) returns jsonb language plpgsql security invoker set search_path='' as $$
declare t public.research_deck_type%rowtype;
begin
 lock table public.research_deck_type in share row exclusive mode;
 select * into t from public.research_deck_type where key=p_key;
 if not found or p_retired is null then raise exception 'category unavailable';end if;
 if p_retired and exists(select 1 from public.research_deck_type where parent_key=p_key and not retired) then return jsonb_build_object('ok',false,'error','此主類型仍有啟用的子類型，請先刪除子類型。');end if;
 if not p_retired and t.parent_key is not null and exists(select 1 from public.research_deck_type where key=t.parent_key and retired) then return jsonb_build_object('ok',false,'error','請先還原所屬主類型。');end if;
 update public.research_deck_type set retired=p_retired where key=p_key;
 return jsonb_build_object('ok',true,'key',p_key,'retired',p_retired);
end $$;
revoke all on function public.research_rule_retire(text,boolean) from public,anon,authenticated;
grant execute on function public.research_rule_retire(text,boolean) to service_role;

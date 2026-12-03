-- Preserve existing mappings; add name-only evidence for the cross-market Perfect Mixer release.
create or replace view public.card_name_by_name with (security_invoker=true) as
with base as (
WITH strict_pairs AS (
         SELECT j.name AS jp_name,
            t.name AS zh_name
           FROM jp_card_catalog j
             JOIN tw_card_catalog t ON j.set_code = t.set_code AND j.collector_number = t.collector_number
          WHERE j.set_code <> ''::text AND j.collector_number <> ''::text AND NOT j.hp IS DISTINCT FROM t.hp AND j.illustrator IS NOT NULL AND t.illustrator IS NOT NULL AND lower(j.illustrator) = lower(t.illustrator)
        ), basic(jp_name, zh_name) AS (
         VALUES ('基本草エネルギー'::text,'基本草能量'::text), ('基本炎エネルギー'::text,'基本火能量'::text), ('基本水エネルギー'::text,'基本水能量'::text), ('基本雷エネルギー'::text,'基本雷能量'::text), ('基本超エネルギー'::text,'基本超能量'::text), ('基本闘エネルギー'::text,'基本鬥能量'::text), ('基本悪エネルギー'::text,'基本惡能量'::text), ('基本鋼エネルギー'::text,'基本鋼能量'::text)
        ), valid_basic AS (
         SELECT b.jp_name,
            b.zh_name
           FROM basic b
          WHERE (EXISTS ( SELECT 1
                   FROM tw_card_catalog t
                  WHERE t.name = b.zh_name)) AND (EXISTS ( SELECT 1
                   FROM jp_card_catalog j
                  WHERE j.name = b.jp_name))
        ), pairs AS (
         SELECT strict_pairs.jp_name,
            strict_pairs.zh_name
           FROM strict_pairs
        UNION ALL
         SELECT card_name_relaxed_candidates.jp_name,
            card_name_relaxed_candidates.zh_name
           FROM card_name_relaxed_candidates
        )
 SELECT p.jp_name,
    min(p.zh_name) AS zh_name
   FROM pairs p
  WHERE NOT (EXISTS ( SELECT 1
           FROM valid_basic b
          WHERE b.jp_name = p.jp_name))
  GROUP BY p.jp_name
 HAVING count(DISTINCT p.zh_name) = 1
UNION ALL
 SELECT valid_basic.jp_name,
    valid_basic.zh_name
   FROM valid_basic
), verified as (
 select j.name jp_name,t.name zh_name from public.jp_card_catalog j cross join public.tw_card_catalog t
 where j.card_id='46197' and t.card_id='11147' and j.name='パーフェクトミキサー' and t.name='完全體攪拌器'
 and not exists(select 1 from base b where b.jp_name=j.name)
), names as (
 select * from base union all select * from verified
), ace_aliases as (
 select distinct x->>'name_jp' jp_name,
 regexp_replace(x->>'name_jp','[[:space:]]*[（(]ACE SPEC[）)][[:space:]]*$','','i') base_name
 from public.jp_decks cross join lateral jsonb_array_elements(cards) x
 where x->>'name_jp' ~* '[（(]ACE SPEC[）)][[:space:]]*$'
)
select jp_name,zh_name from names
union all
select a.jp_name,regexp_replace(n.zh_name,'[[:space:]]*[（(]ACE SPEC[）)][[:space:]]*$','','i')||'（ACE SPEC）'
from ace_aliases a join names n on n.jp_name=a.base_name
where not exists(select 1 from names already where already.jp_name=a.jp_name);

-- Normalize only a leading trainer possessive marker: encoded, ASCII or full-width angle brackets.
-- Keep all original catalog strings, strict matching keys and unique-print image checks intact.
-- Name consensus already permits repeated matching prints; normalize before count(distinct).
create or replace view public.card_name_by_name with (security_invoker=true) as
WITH base AS (
         WITH strict_pairs AS (
                 SELECT j.name AS jp_name,
                    regexp_replace(t.name, '^(?:&lt;|<|＜)([^<>&＜＞]+的)(?:&gt;|>|＞)', '\1') AS zh_name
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
                    regexp_replace(card_name_relaxed_candidates.zh_name, '^(?:&lt;|<|＜)([^<>&＜＞]+的)(?:&gt;|>|＞)', '\1') AS zh_name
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
        ), verified AS (
         SELECT j.name AS jp_name,
            t.name AS zh_name
           FROM jp_card_catalog j
             CROSS JOIN tw_card_catalog t
          WHERE j.card_id = '46197'::text AND t.card_id = '11147'::text AND j.name = 'パーフェクトミキサー'::text AND t.name = '完全體攪拌器'::text AND NOT (EXISTS ( SELECT 1
                   FROM base b
                  WHERE b.jp_name = j.name))
        ), names AS (
         SELECT base.jp_name,
            base.zh_name
           FROM base
        UNION ALL
         SELECT verified.jp_name,
            verified.zh_name
           FROM verified
        ), ace_aliases AS (
         SELECT DISTINCT x.value ->> 'name_jp'::text AS jp_name,
            regexp_replace(x.value ->> 'name_jp'::text, '[[:space:]]*[（(]ACE SPEC[）)][[:space:]]*$'::text, ''::text, 'i'::text) AS base_name
           FROM jp_decks
             CROSS JOIN LATERAL jsonb_array_elements(jp_decks.cards) x(value)
          WHERE (x.value ->> 'name_jp'::text) ~* '[（(]ACE SPEC[）)][[:space:]]*$'::text
        )
 SELECT names.jp_name,
    names.zh_name
   FROM names
UNION ALL
 SELECT a.jp_name,
    regexp_replace(n.zh_name, '[[:space:]]*[（(]ACE SPEC[）)][[:space:]]*$'::text, ''::text, 'i'::text) || '（ACE SPEC）'::text AS zh_name
   FROM ace_aliases a
     JOIN names n ON n.jp_name = a.base_name
  WHERE NOT (EXISTS ( SELECT 1
           FROM names already
          WHERE already.jp_name = a.jp_name));

create or replace view public.card_name_mapping with (security_invoker=true) as
WITH strict AS (
         SELECT j.card_id AS jp_card_id,
            j.name AS jp_name,
            t.card_id AS tw_card_id,
            t.name AS zh_name,
            t.image_url AS tw_image_url,
            j.set_code,
            j.collector_number,
            count(*) OVER (PARTITION BY j.card_id) AS n
           FROM jp_card_catalog j
             JOIN tw_card_catalog t ON j.set_code = t.set_code AND j.collector_number = t.collector_number
          WHERE j.set_code <> ''::text AND j.collector_number <> ''::text AND NOT j.hp IS DISTINCT FROM t.hp AND j.illustrator IS NOT NULL AND t.illustrator IS NOT NULL AND lower(j.illustrator) = lower(t.illustrator)
        ), relaxed AS (
         SELECT c.jp_card_id,
            c.jp_name,
            c.tw_card_id,
            c.zh_name,
            c.tw_image_url,
            c.set_code,
            c.collector_number,
            count(*) OVER (PARTITION BY c.jp_card_id) AS n
           FROM card_name_relaxed_candidates c
        )
 SELECT strict.jp_card_id,
    strict.jp_name,
    strict.tw_card_id,
    regexp_replace(strict.zh_name, '^(?:&lt;|<|＜)([^<>&＜＞]+的)(?:&gt;|>|＞)', '\1') AS zh_name,
    strict.tw_image_url,
    strict.set_code,
    strict.collector_number
   FROM strict
  WHERE strict.n = 1
UNION ALL
 SELECT r.jp_card_id,
    r.jp_name,
    r.tw_card_id,
    regexp_replace(r.zh_name, '^(?:&lt;|<|＜)([^<>&＜＞]+的)(?:&gt;|>|＞)', '\1') AS zh_name,
    r.tw_image_url,
    r.set_code,
    r.collector_number
   FROM relaxed r
  WHERE r.n = 1 AND NOT (EXISTS ( SELECT 1
           FROM strict s
          WHERE s.jp_card_id = r.jp_card_id));


-- Compute expensive mappings once per catalog search instead of expanding them at each join.
create or replace view public.research_catalog_rows with (security_invoker=true) as
WITH mapped_prints AS MATERIALIZED (SELECT * FROM public.card_name_mapping), mapped_names AS MATERIALIZED (SELECT * FROM public.card_name_by_name), tw_names AS MATERIALIZED (
         SELECT mapped_names.zh_name,
            min(mapped_names.jp_name) AS jp_name
           FROM mapped_names
          GROUP BY mapped_names.zh_name
         HAVING count(DISTINCT mapped_names.jp_name) = 1
        ), categories AS MATERIALIZED (
         SELECT x.value ->> 'card_id'::text AS card_id,
            min(x.value ->> 'category'::text) AS category
           FROM jp_decks d
             CROSS JOIN LATERAL jsonb_array_elements(d.cards) x(value)
          GROUP BY (x.value ->> 'card_id'::text)
         HAVING count(DISTINCT x.value ->> 'category'::text) = 1
        ), tw_categories AS MATERIALIZED (
         SELECT m.tw_card_id,
            min(c_1.category) AS category
           FROM mapped_prints m
             JOIN categories c_1 ON c_1.card_id = m.jp_card_id
          GROUP BY m.tw_card_id
         HAVING count(DISTINCT c_1.category) = 1
        ), cards AS (
         SELECT 'JP'::text AS market,
            j.card_id,
            j.name,
            j.set_code,
            j.collector_number,
            j.illustrator,
            j.hp,
            j.image_url,
            j.source_url,
            COALESCE(m.zh_name, n.zh_name) AS other_name,
            m.tw_card_id AS other_id,
            m.tw_image_url AS other_image,
            COALESCE(c_1.category,
                CASE
                    WHEN j.hp IS NOT NULL THEN 'pke'::text
                    ELSE NULL::text
                END) AS category,
            NULL::text AS native_product
           FROM jp_card_catalog j
             LEFT JOIN mapped_prints m ON m.jp_card_id = j.card_id
             LEFT JOIN mapped_names n ON n.jp_name = j.name
             LEFT JOIN categories c_1 ON c_1.card_id = j.card_id
        UNION ALL
         SELECT 'TW'::text,
            t.card_id,
            t.name,
            t.set_code,
            t.collector_number,
            t.illustrator,
            t.hp,
            t.image_url,
            t.source_url,
            n.jp_name,
            NULL::text AS text,
            NULL::text AS text,
            COALESCE(c_1.category,
                CASE
                    WHEN t.hp IS NOT NULL THEN 'pke'::text
                    ELSE NULL::text
                END) AS "coalesce",
            t.product_name
           FROM tw_card_catalog t
             LEFT JOIN tw_names n ON n.zh_name = t.name
             LEFT JOIN tw_categories c_1 ON c_1.tw_card_id = t.card_id
        ), aliases AS MATERIALIZED (
         SELECT DISTINCT ON (x.market, x.name_key) x.market,
            x.name_key,
            x.family_id,
            x.ja,
            x.zh
           FROM ( SELECT 'JP'::text AS market,
                    lower(research_species.ja) AS name_key,
                    research_species.family_id,
                    research_species.ja,
                    research_species.zh,
                    research_species.species_id
                   FROM research_species
                UNION ALL
                 SELECT 'TW'::text,
                    lower(research_species.zh) AS lower,
                    research_species.family_id,
                    research_species.ja,
                    research_species.zh,
                    research_species.species_id
                   FROM research_species) x
          ORDER BY x.market, x.name_key, x.species_id
        ), keyed AS MATERIALIZED (
         SELECT c_1.market,
            c_1.card_id,
            c_1.name,
            c_1.set_code,
            c_1.collector_number,
            c_1.illustrator,
            c_1.hp,
            c_1.image_url,
            c_1.source_url,
            c_1.other_name,
            c_1.other_id,
            c_1.other_image,
            c_1.category,
            c_1.native_product,
                CASE
                    WHEN c_1.category = 'pke'::text OR c_1.hp IS NOT NULL THEN research_species_key(c_1.name)
                    ELSE NULL::text
                END AS family_key
           FROM cards c_1
        )
 SELECT c.market,
    c.card_id,
    c.name,
    c.set_code,
    c.collector_number,
    c.illustrator,
    c.hp,
    c.image_url,
    c.source_url,
    c.other_name,
    c.other_id,
    c.other_image,
    c.category,
    c.native_product,
    s.family_id,
    s.ja AS species_ja,
    s.zh AS species_zh,
    COALESCE(p.product_name, c.native_product) AS product_name,
    p.release_date
   FROM keyed c
     LEFT JOIN aliases s ON s.market = c.market AND s.name_key = c.family_key
     LEFT JOIN catalog_product p ON p.market_code = c.market AND p.source_system = 'official'::text AND p.source_product_id = c.set_code AND p.language_code =
        CASE
            WHEN c.market = 'JP'::text THEN 'ja'::text
            ELSE 'zh-TW'::text
        END;

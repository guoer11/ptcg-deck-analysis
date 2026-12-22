-- Same classification logic as research_deck_classified, scoped before materialization.
-- Keep this routine in sync if the view's classification logic is changed.
CREATE OR REPLACE FUNCTION public.research_event_deck_labels_v1(p_codes text[])
 RETURNS TABLE(deck_code text, leaf_label text, group_label text, method text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
SELECT q.deck_code::text, q.leaf_label::text, q.group_label::text, q.method::text
FROM (
WITH used_decks AS MATERIALIZED (
         SELECT jp_decks.deck_code,
            jp_decks.cards
           FROM jp_decks
          WHERE jp_decks.total_cards = 60
            AND cardinality(p_codes) BETWEEN 1 AND 64
            AND jp_decks.deck_code = ANY(p_codes)
        ), raw AS MATERIALIZED (
         SELECT d.deck_code,
            x.value ->> 'name_jp'::text AS jp,
            x.value ->> 'card_id'::text AS card_id,
            x.value ->> 'category'::text AS category,
            (x.value ->> 'count'::text)::integer AS copies,
            x.value ->> 'image_url'::text AS image
           FROM used_decks d
             CROSS JOIN LATERAL jsonb_array_elements(d.cards) x(value)
        ), names AS MATERIALIZED (
         SELECT raw.deck_code,
            raw.jp,
            sum(raw.copies)::integer AS copies,
            min(raw.image) AS image
           FROM raw
          WHERE raw.category = 'pke'::text
          GROUP BY raw.deck_code, raw.jp
        ), all_counts AS MATERIALIZED (
         SELECT x.deck_code,
            x.kind,
            x.value,
            sum(x.copies)::integer AS copies
           FROM ( SELECT raw.deck_code,
                    'name'::text AS kind,
                    raw.jp AS value,
                    raw.copies
                   FROM raw
                UNION ALL
                 SELECT raw.deck_code,
                    'print'::text,
                    raw.card_id,
                    raw.copies
                   FROM raw) x
          WHERE x.value IS NOT NULL
          GROUP BY x.deck_code, x.kind, x.value
        ), counts AS MATERIALIZED (
         SELECT all_counts.deck_code,
            jsonb_object_agg((all_counts.kind || ':'::text) || all_counts.value, all_counts.copies) AS counts
           FROM all_counts
          GROUP BY all_counts.deck_code
        ), custom AS MATERIALIZED (
         SELECT d.deck_code,
            r_1.key,
            t_1.label,
            r_1.priority AS score,
            t_1.image_url AS image
           FROM counts d
             CROSS JOIN research_deck_rule r_1
             JOIN research_deck_type t_1 ON t_1.key = r_1.key
          WHERE NOT t_1.retired AND r_1.enabled AND NOT (EXISTS ( SELECT 1
                   FROM jsonb_array_elements(r_1.required) x(value)
                  WHERE COALESCE((d.counts ->> (((x.value ->> 'kind'::text) || ':'::text) || (x.value ->> 'value'::text)))::integer, 0) < ((x.value ->> 'min'::text)::integer))) AND NOT (EXISTS ( SELECT 1
                   FROM jsonb_array_elements(r_1.excluded) x(value)
                  WHERE COALESCE((d.counts ->> (((x.value ->> 'kind'::text) || ':'::text) || (x.value ->> 'value'::text)))::integer, 0) >= ((x.value ->> 'min'::text)::integer)))
        ), builtin AS MATERIALIZED (
         SELECT n.deck_code,
            r_1.key,
            t_1.label,
            n.copies * 3 + COALESCE(b.copies, 0) + COALESCE(s.copies, 0) AS score,
            COALESCE(t_1.image_url, n.image) AS image
           FROM names n
             JOIN research_builtin_deck_rules r_1 ON r_1.jp = n.jp
             JOIN research_deck_type t_1 ON t_1.key = r_1.key
             LEFT JOIN names b ON b.deck_code = n.deck_code AND b.jp = r_1.base
             LEFT JOIN names s ON s.deck_code = n.deck_code AND s.jp = r_1.stage
          WHERE NOT t_1.retired AND n.copies >= r_1.min_copies AND (r_1.base IS NULL OR COALESCE(b.copies, 0) > 0)
        ), candidates AS (
         SELECT custom.deck_code,
            custom.key,
            custom.label,
            custom.score,
            custom.image,
            'custom'::text AS method,
            1 AS tier
           FROM custom
        UNION ALL
         SELECT builtin.deck_code,
            builtin.key,
            builtin.label,
            builtin.score,
            builtin.image,
            'builtin'::text,
            0
           FROM builtin
        ), ranked AS MATERIALIZED (
         SELECT candidates.deck_code,
            candidates.key,
            candidates.label,
            candidates.score,
            candidates.image,
            candidates.method,
            candidates.tier,
            dense_rank() OVER (PARTITION BY candidates.deck_code ORDER BY candidates.tier DESC, candidates.score DESC) AS pos
           FROM candidates
        ), chosen AS (
         SELECT ranked.deck_code,
                CASE
                    WHEN count(*) = 1 THEN min(ranked.key)
                    ELSE 'mixed'::text
                END AS key,
                CASE
                    WHEN count(*) = 1 THEN min(ranked.image)
                    ELSE NULL::text
                END AS image,
                CASE
                    WHEN count(*) > 1 THEN 'tie'::text
                    ELSE min(ranked.method)
                END AS method
           FROM ranked
          WHERE ranked.pos = 1
          GROUP BY ranked.deck_code
        ), diagnostics AS (
         SELECT ranked.deck_code,
            jsonb_agg(jsonb_build_object('key', ranked.key, 'label', ranked.label, 'score', ranked.score, 'method', ranked.method, 'top', ranked.pos = 1) ORDER BY ranked.tier DESC, ranked.score DESC, ranked.key) AS candidates
           FROM ranked
          GROUP BY ranked.deck_code
        ), resolved AS (
         SELECT d.deck_code,
            COALESCE(o.key, c.key, 'unknown'::text) AS leaf_key,
                CASE
                    WHEN o.key IS NOT NULL THEN 'manual'::text
                    ELSE COALESCE(c.method, 'unknown'::text)
                END AS method,
            COALESCE(z.candidates, '[]'::jsonb) AS candidates,
                CASE
                    WHEN o.key IS NULL THEN c.image
                    ELSE NULL::text
                END AS fallback_image
           FROM used_decks d
             LEFT JOIN chosen c USING (deck_code)
             LEFT JOIN diagnostics z USING (deck_code)
             LEFT JOIN ( SELECT o_1.deck_code,
                    o_1.key
                   FROM research_deck_override o_1
                     JOIN research_deck_type t_1 ON t_1.key = o_1.key
                  WHERE NOT t_1.retired) o USING (deck_code)
        )
 SELECT r.deck_code,
    r.leaf_key,
    COALESCE(t.label,
        CASE
            WHEN r.leaf_key = 'mixed'::text THEN '混合構築／待確認'::text
            ELSE '尚未分類'::text
        END) AS leaf_label,
    COALESCE(t.parent_key, r.leaf_key) AS group_key,
    COALESCE(parent.label, t.label,
        CASE
            WHEN r.leaf_key = 'mixed'::text THEN '混合構築／待確認'::text
            ELSE '尚未分類'::text
        END) AS group_label,
    COALESCE(parent.image_url, t.image_url, r.fallback_image) AS image,
    r.method,
    r.candidates
   FROM resolved r
     LEFT JOIN research_deck_type t ON t.key = r.leaf_key
     LEFT JOIN research_deck_type parent ON parent.key = t.parent_key
) q;
$function$;
REVOKE ALL ON FUNCTION public.research_event_deck_labels_v1(text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.research_event_deck_labels_v1(text[]) TO service_role;

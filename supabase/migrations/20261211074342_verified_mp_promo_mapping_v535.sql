-- v5.3.5: reviewed cross-market M-P matches; numbering alone is not proof.
-- Gameplay fingerprints guard against source changes.
CREATE OR REPLACE VIEW public.card_name_mapping WITH (security_invoker=true) AS
WITH original AS (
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
                  WHERE j.set_code <> ''::text AND j.set_code <> 'M-P' AND j.collector_number <> ''::text AND NOT j.hp IS DISTINCT FROM t.hp AND j.illustrator IS NOT NULL AND t.illustrator IS NOT NULL AND lower(j.illustrator) = lower(t.illustrator)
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
            regexp_replace(strict.zh_name, '^(?:&lt;|<|＜)([^<>&＜＞]+的)(?:&gt;|>|＞)'::text, '\1'::text) AS zh_name,
            strict.tw_image_url,
            strict.set_code,
            strict.collector_number
           FROM strict
          WHERE strict.n = 1
        UNION ALL
         SELECT r.jp_card_id,
            r.jp_name,
            r.tw_card_id,
            regexp_replace(r.zh_name, '^(?:&lt;|<|＜)([^<>&＜＞]+的)(?:&gt;|>|＞)'::text, '\1'::text) AS zh_name,
            r.tw_image_url,
            r.set_code,
            r.collector_number
           FROM relaxed r
          WHERE r.n = 1 AND NOT (EXISTS ( SELECT 1
                   FROM strict s
                  WHERE s.jp_card_id = r.jp_card_id))
        ), verified AS (
         SELECT j.card_id AS jp_card_id,
            j.name AS jp_name,
            t.card_id AS tw_card_id,
                CASE
                    WHEN j.name = 'ダイゴのダンバル'::text THEN '大吾的鐵啞鈴'::text
                    ELSE '大吾的金屬怪'::text
                END AS zh_name,
            t.image_url AS tw_image_url,
            j.set_code,
            j.collector_number
           FROM ( VALUES ('47276'::text,'12586'::text), ('47291'::text,'12601'::text), ('47277'::text,'12587'::text)) p(jp, tw)
             JOIN jp_card_catalog j ON j.card_id = p.jp
             JOIN tw_card_catalog t ON t.card_id = p.tw
          WHERE j.set_code = 'SVOD'::text AND t.set_code = 'SVOD'::text AND j.hp = t.hp AND (j.name = 'ダイゴのダンバル'::text AND t.name ~~ '%大吾%鐵啞鈴%'::text OR j.name = 'ダイゴのメタング'::text AND t.name ~~ '%大吾%金屬怪%'::text)
        UNION ALL
         SELECT j.card_id,j.name,t.card_id,t.name,t.image_url,j.set_code,j.collector_number
         FROM (VALUES
('48248','14085','ラプラスex','拉普拉斯ex','2595324892b7bd1a','56da95a2ee8e10d2','M-P'),
('48251','14088','あなあけスコップ','開洞之鏟','158c43e8c69dfb74','49110109b2c623a2','M-P'),
('48258','19246','ピカチュウ','皮卡丘','468ca7b51cd50405','da84a69eb5089111','M-P'),
('48318','14445','勝利のしるし','勝利之證','f9b0af59acb60ef4','e8a601dedac7c6e3','M-P'),
('48479','19668','おいわいファンファーレ','慶祝開場樂','70fbb245be4f7046','05df27d16fc63b5c','M-P'),
('48481','14463','ワルビアルex','流氓鱷ex','ab6e1bef160790fc','e933e4deb84304e6','M-P'),
('48484','14466','逆境ほけん','逆境保險','cdb35a4c196968c1','957c22e8b36f0cd3','M-P'),
('49716','17975','メガエルレイドex','超級艾路雷朵ex','d8baa4d41b25f3bb','3c359ad2de5e1260','M-P'),
('50035','18072','ヤドン','呆呆獸','946316abbdcf38de','8d5e5b9e1b45a653','M-P'),
('50036','18073','メガヤドランex','超級呆殼獸ex','ff536f8b04cf94fe','37e0a2abcc8d16cf','M-P'),
('50040','18077','ジェット','捷朵','853ca6ddd4834d73','515bce90b6fdaef8','M-P'),
('50174','18560','メガマフォクシーex','超級妖火紅狐ex','8b0b9772f4b73336','829369cb5e6ac2fe','M-P'),
('50177','18564','グリ','古歷','09f434fca6566a69','73e70942c2715ec5','M-P'),
('50301','19669','ピカチュウ','皮卡丘','9a9071edf5c0ff26','4f73f4ef0e7cb813','M-P'),
('50471','19625','メガシャリタツex','超級米立龍ex','83060afedccc00a3','715d345c6a5325db','M-P'),
('50475','19629','デウロ','玳蘿','dbb314ec6bcabdae','4a9fccd1a38b193c','M-P'),
('50488','19550','メガエルレイドex','超級艾路雷朵ex','d8baa4d41b25f3bb','3c359ad2de5e1260','M-P'),
('50491','19668','おいわいファンファーレ','慶祝開場樂','70fbb245be4f7046','05df27d16fc63b5c','M-P'),
('50781','20124','メガヒードランex','超級席多藍恩ex','e6e3c7fe47a8259a','710933eb7a00cfa0','M-P'),
('50783','20126','ハルジオ','春紫','45a22ab535b28df1','5224f123b7ab0507','M-P'),
('50785','19720','フシギダネ','妙蛙種子','365279c6624bbbd3','3b5b7014130141ed','M-P'),
('50786','19721','ヒトカゲ','小火龍','c38ba5b2e9e88a93','f738eeac46d16337','M-P'),
('50787','19722','ゼニガメ','傑尼龜','03c560913c8bfe7c','84ce6bffb2370728','M-P'),
('50788','19723','チコリータ','菊草葉','1570e6f3b28b8297','f5cee0c719b54161','M-P'),
('50789','19724','ヒノアラシ','火球鼠','ec8355230d5d8988','65ca3689cc970642','M-P'),
('50790','19725','ワニノコ','小鋸鱷','cbb33377cccff34b','09522fef8fa14d54','M-P'),
('50791','19726','キモリ','木守宮','7dfee3c88b4ae6fd','77ede2dcc5209385','M-P'),
('50792','19727','アチャモ','火稚雞','fe701c4f1071aa6d','40e7fd927c9a5110','M-P'),
('50793','19728','ミズゴロウ','水躍魚','96d29499bbc6a908','90dd358d96e67df6','M-P'),
('50794','19729','ナエトル','草苗龜','0f5dc8105339144e','e7b50d3ae9374bc8','M-P'),
('50795','19730','ヒコザル','小火焰猴','dd1ecbc120ff04d5','4fcceb09b770d6d7','M-P'),
('50796','19731','ポッチャマ','波加曼','cd799097d403d3e2','ae92e0fc9eee6453','M-P'),
('50797','19732','ツタージャ','藤藤蛇','a226e071591af19d','5ad8f8bed4132b2f','M-P'),
('50798','19733','ポカブ','暖暖豬','6b53a6f09022576a','eb4b7b5b71d52432','M-P'),
('50799','19734','ミジュマル','水水獺','f129f8abe2684bac','e6e01db6e02e0158','M-P'),
('50800','19735','ハリマロン','哈力栗','43c151f27265ba93','b514ebbd2108c4f3','M-P'),
('50801','19736','フォッコ','火狐狸','d623d9a965e3f276','99664dd3df6d885a','M-P'),
('50802','19737','ケロマツ','呱呱泡蛙','4a4f9895035919ca','3a1155494b14e0c5','M-P'),
('50803','19738','モクロー','木木梟','9dbb496708a938d9','cf374a12c5b39af5','M-P'),
('50804','19739','ニャビー','火斑喵','cc53e964187fc332','2a79f7b4b09d08c7','M-P'),
('50805','19740','アシマリ','球球海獅','4a7d2d3f911c65db','3b2f0d78fe0097d2','M-P'),
('50806','19741','サルノリ','敲音猴','9b65c125bfa51b4e','55516b890a52d63e','M-P'),
('50807','19742','ヒバニー','炎兔兒','c58f35aafe85718d','d86e247770e0b149','M-P'),
('50808','19743','メッソン','淚眼蜥','021373a84dbce0d6','d2bc6ee1c3c25939','M-P'),
('50809','19744','ニャオハ','新葉喵','8c277e4639794b14','85bc820542f47a22','M-P'),
('50810','19745','ホゲータ','呆火鱷','90da379aabc43fa2','f6b0f98aa40d88d4','M-P'),
('50811','19746','クワッス','潤水鴨','1b072ca28a4a11c9','58ba9decb3d1319d','M-P'),
('50969','17131','ポケギア3.0','寶可裝置3.0','3fad38fb6e0b2441','09e1b2e6d90298e6','MC')
         ) p(jp,tw,jp_name,zh_name,jp_fingerprint,tw_fingerprint,tw_set)
         JOIN public.jp_card_catalog j ON j.card_id=p.jp AND j.name=p.jp_name AND j.set_code='M-P'
         JOIN public.tw_card_catalog t ON t.card_id=p.tw AND t.name=p.zh_name AND t.set_code=p.tw_set
         WHERE j.hp IS NOT DISTINCT FROM t.hp
           AND j.gameplay->>'complete'='true' AND t.gameplay->>'complete'='true'
           AND left(j.effect_key,16)=p.jp_fingerprint AND left(t.effect_key,16)=p.tw_fingerprint
        )
 SELECT original.jp_card_id,
    original.jp_name,
    original.tw_card_id,
    original.zh_name,
    original.tw_image_url,
    original.set_code,
    original.collector_number
   FROM original
  WHERE NOT (original.jp_card_id IN ( SELECT verified.jp_card_id
           FROM verified))
UNION ALL
 SELECT verified.jp_card_id,
    verified.jp_name,
    verified.tw_card_id,
    verified.zh_name,
    verified.tw_image_url,
    verified.set_code,
    verified.collector_number
   FROM verified;
CREATE OR REPLACE VIEW public.card_name_by_name WITH (security_invoker=true) AS
WITH original AS (
         WITH base AS (
                 WITH strict_pairs AS (
                         SELECT j.name AS jp_name,
                            regexp_replace(t.name, '^(?:&lt;|<|＜)([^<>&＜＞]+的)(?:&gt;|>|＞)'::text, '\1'::text) AS zh_name
                           FROM jp_card_catalog j
                             JOIN tw_card_catalog t ON j.set_code = t.set_code AND j.collector_number = t.collector_number
                          WHERE j.set_code <> ''::text AND j.set_code <> 'M-P' AND j.collector_number <> ''::text AND NOT j.hp IS DISTINCT FROM t.hp AND j.illustrator IS NOT NULL AND t.illustrator IS NOT NULL AND lower(j.illustrator) = lower(t.illustrator)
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
                            regexp_replace(card_name_relaxed_candidates.zh_name, '^(?:&lt;|<|＜)([^<>&＜＞]+的)(?:&gt;|>|＞)'::text, '\1'::text) AS zh_name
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
                  WHERE already.jp_name = a.jp_name))
        ), verified AS (
         SELECT card_name_mapping.jp_name,
            min(card_name_mapping.zh_name) AS zh_name
           FROM card_name_mapping
          WHERE (card_name_mapping.jp_card_id = ANY (ARRAY['47276'::text, '47291'::text, '47277'::text])) AND (card_name_mapping.jp_name = ANY (ARRAY['ダイゴのダンバル'::text, 'ダイゴのメタング'::text])) OR card_name_mapping.set_code='M-P'
          GROUP BY card_name_mapping.jp_name
         HAVING count(DISTINCT card_name_mapping.zh_name) = 1
        )
 SELECT original.jp_name,
    original.zh_name
   FROM original
  WHERE NOT (original.jp_name IN ( SELECT verified.jp_name
           FROM verified))
UNION ALL
 SELECT verified.jp_name,
    verified.zh_name
   FROM verified;
CREATE OR REPLACE FUNCTION public.research_display_images_v520(p_ids text[])
 RETURNS TABLE(jp_card_id text, jp_name text, tw_card_id text, zh_name text, tw_image_url text, image_match text)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
with source as materialized (
 select j.* from public.jp_card_catalog j where cardinality(p_ids) between 1 and 60 and j.card_id=any(p_ids)
), candidates as (
 select s.card_id as jp_card_id,s.name as jp_name,t.card_id as tw_card_id,m.zh_name,t.image_url as tw_image_url,case when s.card_id in ('48258','48318','48479','50491','50969') then 'effect' else 'exact' end as image_match,0 as priority
 from source s join public.card_name_mapping_cache_v501 m on m.jp_card_id=s.card_id join public.tw_card_catalog t on t.card_id=m.tw_card_id
 union all
 select s.card_id,s.name,t.card_id,m.zh_name,t.image_url,'effect',1
 from source s join public.jp_card_catalog j on j.name=s.name and j.effect_key=s.effect_key
 join public.card_name_mapping_cache_v501 m on m.jp_card_id=j.card_id join public.tw_card_catalog t on t.card_id=m.tw_card_id
 where s.gameplay->>'complete'='true' and j.gameplay->>'complete'='true' and t.gameplay->>'complete'='true'
 union all
 select s.card_id,s.name,t.card_id,t.name,t.image_url,'basic_energy',2
 from source s join (values ('基本草エネルギー','基本【草】能量'),('基本炎エネルギー','基本【火】能量'),('基本水エネルギー','基本【水】能量'),('基本雷エネルギー','基本【雷】能量'),('基本超エネルギー','基本【超】能量'),('基本闘エネルギー','基本【鬥】能量'),('基本悪エネルギー','基本【惡】能量'),('基本鋼エネルギー','基本【鋼】能量')) e(jp,zh) on s.name=e.jp
 join public.tw_card_catalog t on t.name=e.zh and t.gameplay->>'kind'='基本能量卡'
 where s.gameplay->>'kind'='基本エネルギー'
)
select distinct on (c.jp_card_id) c.jp_card_id,c.jp_name,c.tw_card_id,c.zh_name,c.tw_image_url,c.image_match
from candidates c
where c.tw_image_url ~ '^https://asia\.pokemon-card\.com/tw/card-img/[A-Za-z0-9_.%-]+\.(png|jpg|jpeg)$'
order by c.jp_card_id,c.priority,case when c.tw_card_id ~ '^[0-9]{1,10}$' then c.tw_card_id::bigint end desc nulls last,c.tw_card_id;
$function$;
CREATE OR REPLACE FUNCTION public.research_effect_candidates_v210(p_ids text[], p_pref text)
 RETURNS TABLE(jp_card_id text, jp_name text, tw_card_id text, zh_name text, tw_image_url text, set_code text, collector_number text, match_method text, standard_seen_at timestamp with time zone)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
with eligible_tw as materialized (select * from public.tw_card_catalog where standard_seen_at>=now()-interval '7 days'),
seeds as materialized (select j.card_id,j.name,j.effect_key from public.jp_card_catalog j where j.card_id=any(p_ids) and j.effect_key is not null and exists(select 1 from eligible_tw)),
same_jp as materialized (
 select s.card_id src,s.name src_name,j.card_id anchor from seeds s join public.jp_card_catalog j on j.effect_key=s.effect_key and j.name=s.name
), mapped as materialized (select m.* from public.card_name_mapping m where exists(select 1 from same_jp)), bridges as materialized (
 select a.src,a.src_name,a.anchor,m.tw_card_id,t.effect_key tw_key,t.name tw_name
 from same_jp a join mapped m on m.jp_card_id=a.anchor join public.tw_card_catalog t on t.card_id=m.tw_card_id
), choices as (
 select b.src,b.src_name,b.anchor,t.card_id,t.name,t.image_url,t.set_code,t.collector_number,t.gameplay,t.standard_seen_at,(select max(p.release_date) from public.catalog_product p where p.market_code='TW' and p.series_code=t.set_code and p.source_system='official') release_date,
 case when b.anchor=b.src and b.tw_card_id=t.card_id and b.src not in ('48258','48318','48479','50491','50969') then 'exact' else 'effect' end method
 from bridges b join eligible_tw t on t.card_id=b.tw_card_id or (b.tw_key is not null and t.effect_key=b.tw_key and t.name=b.tw_name)
), dedup as (
 select distinct on (src,card_id) * from choices order by src,card_id,case when method='exact' then 0 else 1 end,anchor
), ranked as (
 select *,row_number() over(partition by src order by
 case when p_pref='original' and method='exact' then 0 when p_pref='original' then 1 else 0 end,
 case when p_pref='normal' and (gameplay->>'rarity' in ('C','U','R','RR') or (coalesce(gameplay->>'rarity','')='' and case when collector_number ~ '^[0-9]+/[0-9]+$' then split_part(collector_number,'/',1)::int<=split_part(collector_number,'/',2)::int else false end)) then 0
 when p_pref='rare' and gameplay->>'rarity' in ('AR','SAR','SR','UR','HR','MA','MUR') then 0 when p_pref in ('normal','rare') then 1 else 0 end,
 case when p_pref='newest' then release_date end desc nulls last,
 case when p_pref='newest' and card_id ~ '^[0-9]{1,10}$' then card_id::bigint end desc nulls last,
 case when method='exact' then 0 else 1 end,card_id) seq
 from dedup
)
select src,src_name,card_id,name,image_url,set_code,collector_number,method,standard_seen_at from ranked where seq=1 or (p_pref='all' and seq<=100) order by src,seq;
$function$;
UPDATE analysis_private.card_mapping_cache_state_v501 SET generation=generation+1 WHERE singleton;
SELECT analysis_private.refresh_card_mapping_cache_v501();
DO $$ BEGIN
IF NOT EXISTS (SELECT 1 FROM public.card_name_mapping_cache_v501 WHERE jp_card_id='50177' AND tw_card_id='18564' AND zh_name='古歷') THEN RAISE EXCEPTION 'Gri mapping not refreshed'; END IF;
IF EXISTS (SELECT 1 FROM public.card_name_mapping_cache_v501 WHERE jp_card_id='50969' AND zh_name<>'寶可裝置3.0') THEN RAISE EXCEPTION 'False Pokegear mapping remains'; END IF;
IF EXISTS (SELECT 1 FROM public.research_display_images_v520(ARRAY['50485']) WHERE jp_card_id='50485') THEN RAISE EXCEPTION 'Unverified Eevee match'; END IF;
END $$;

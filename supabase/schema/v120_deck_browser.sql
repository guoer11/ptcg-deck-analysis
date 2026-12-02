-- v1.2.0: conservative, provisional archetype groups from archived 60-card lists.
-- No modification to imported results or existing card mapping.
create or replace function public.research_deck_browser(p_environment text,p_division text,p_type integer,p_group text,p_offset integer)
returns jsonb language sql stable security invoker set search_path='' as $$
with rules(key,label,jp,min_copies,base,stage) as (values
('dragapult','多龍巴魯托ex','ドラパルトex',1,'ドラメシヤ','ドロンチ'),
('talonflame','烈箭鷹ex','ファイアローex',2,null,null),
('kangaskhan','超級袋獸ex BOX','メガガルーラex',2,null,null),
('ogerpon','厄鬼椪BOX','オーガポン みどりのめんex',3,null,null),
('raging-bolt','猛雷鼓ex','タケルライコex',2,null,null),
('alakazam','胡地','フーディン',1,'ケーシィ','ユンゲラー'),
('blaziken','火焰雞ex','バシャーモex',1,'アチャモ','ワカシャモ'),
('metagross','巨金怪','メタグロス',1,'ダンバル','メタング'),
('meganium','大竺葵','メガニウム',1,'チコリータ','ベイリーフ'),
('lucario','超級路卡利歐ex','メガルカリオex',1,'リオル',null),
('excadrill','超級龍頭地鼠ex','メガドリュウズex',1,'モグリュー',null),
('rayquaza','超級烈空坐ex','メガレックウザex',2,null,null),
('zoroark','N的索羅亞克ex','Nのゾロアークex',1,'Nのゾロア',null),
('slowking','呆呆王','ヤドキング',1,'ヤドン',null),
('hydrapple','蜜集大蛇ex','カミツオロチex',1,'カジッチュ','カミッチュ'),
('banette','詛咒娃娃','ジュペッタ',1,'カゲボウズ',null),
('garchomp','竹蘭的烈咬陸鯊ex','シロナのガブリアスex',1,'シロナのフカマル','シロナのガバイト'),
('greninja','甲賀忍蛙ex','ゲッコウガex',1,'ケロマツ','ゲコガシラ'),
('arboliva','奧利瓦ex','オリーヴァex',1,'ミニーブ','オリーニョ'),
('froslass','超級雪妖女ex','メガユキメノコex',1,'ユキワラシ',null),
('sharpedo','超級巨牙鯊ex','メガサメハダーex',1,'キバニア',null),
('lopunny','超級長耳兔ex','メガミミロップex',1,'ミミロル',null),
('starmie','超級寶石海星ex','メガスターミーex',1,'ヒトデマン',null),
('honchkrow','火箭隊的烏鴉頭頭','ロケット団のドンカラス',1,'ロケット団のヤミカラス',null),
('grimmsnarl','瑪俐的長毛巨魔ex','マリィのオーロンゲex',1,'マリィのベロバー',null),
('ceruledge','蒼炎刃鬼ex','ソウブレイズex',1,'カルボウ',null),
('venusaur','超級妙蛙花ex','メガフシギバナex',1,'フシギダネ','フシギソウ'),
('crustle','岩殿居蟹','イワパレス',1,'イシズマイ',null),
('hooh','阿響的鳳王ex','ヒビキのホウオウex',2,null,null),
('pecharunt','桃歹郎ex','モモワロウex',3,null,null),
('clefairy','莉莉艾的皮皮ex','リーリエのピッピex',3,null,null)
), included as materialized (
select r.event_id,r.result_no,r.rank,r.deck_code,e.event_date,e.title,e.shop_name,e.division,e.prefecture,e.event_type,e.environment_id,d.cards
from public.jp_results r join public.jp_decks d on d.deck_code=r.deck_code and d.total_cards=60
join public.research_event_environment e on e.event_id=r.event_id
where (p_environment='' or (p_environment='unassigned' and e.environment_id is null) or e.environment_id::text=p_environment)
and (p_division='' or e.division=p_division) and (p_type=0 or e.event_type=p_type)
), used_decks as (select distinct deck_code,cards from included),
names as materialized (
select d.deck_code,x->>'name_jp' jp,sum((x->>'count')::int)::int copies,min(x->>'image_url') image
from used_decks d cross join lateral jsonb_array_elements(d.cards) x
where x->>'category'='pke' group by d.deck_code,x->>'name_jp'
), scored as (
select n.deck_code,r.key,r.label,r.jp,n.image,
-- Main card count plus verified evolution line; a supporting single card is insufficient.
n.copies*3+coalesce(b.copies,0)+coalesce(s.copies,0) score
from names n join rules r on r.jp=n.jp
left join names b on b.deck_code=n.deck_code and b.jp=r.base
left join names s on s.deck_code=n.deck_code and s.jp=r.stage
where n.copies>=r.min_copies and (r.base is null or coalesce(b.copies,0)>0)
), ranked as (
select *,dense_rank() over(partition by deck_code order by score desc) pos from scored
), chosen as (
select deck_code,case when count(*)=1 then min(key) else 'mixed' end key,
case when count(*)=1 then min(label) else '混合構築／待確認' end label,
case when count(*)=1 then min(jp) else '' end jp,
case when count(*)=1 then min(image) end image
from ranked where pos=1 group by deck_code
), entries as materialized (
select i.event_id,i.result_no,i.rank,i.deck_code,i.event_date,i.title,i.shop_name,i.division,i.prefecture,i.event_type,i.environment_id,
coalesce(c.key,'unknown') group_key,coalesce(c.label,'尚未分類') group_label,coalesce(c.jp,'') jp,c.image
from included i left join chosen c using(deck_code)
), groups as (
select group_key,min(group_label) label,min(jp) jp,min(image) image,count(*) n,count(distinct event_id) events,count(*) filter(where rank=1) first_places
from entries group by group_key order by n desc,group_key
), filtered as (select * from entries where group_key=p_group),
page as (select * from filtered order by event_date desc,rank,event_id desc,result_no limit 36 offset greatest(p_offset,0))
select jsonb_build_object('total',(select count(*) from entries),'groups',coalesce((select jsonb_agg(to_jsonb(groups)) from groups),'[]'::jsonb),
'count',(select count(*) from filtered),'rows',coalesce((select jsonb_agg(to_jsonb(page)) from page),'[]'::jsonb));
$$;
revoke all on function public.research_deck_browser(text,text,integer,text,integer) from public,anon,authenticated;
grant execute on function public.research_deck_browser(text,text,integer,text,integer) to service_role;
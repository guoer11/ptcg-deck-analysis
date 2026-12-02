-- v1.3.0: private editable categories and rules. Built-in scoring is retained as fallback.
create table public.research_deck_type(
 key text primary key check(key ~ '^[a-z0-9-]{1,40}$' and key not in ('mixed','unknown','pending')),
 label text not null check(length(trim(label)) between 1 and 80),
 parent_key text references public.research_deck_type(key),
 image_url text,
 check(parent_key is null or parent_key<>key)
);
create table public.research_deck_rule(
 key text primary key references public.research_deck_type(key),
 enabled boolean not null default true,
 priority integer not null default 100 check(priority between 0 and 10000),
 required jsonb not null check(jsonb_typeof(required)='array' and jsonb_array_length(required) between 1 and 20),
 excluded jsonb not null default '[]'::jsonb check(jsonb_typeof(excluded)='array' and jsonb_array_length(excluded)<=20)
);
create table public.research_deck_override(
 deck_code text primary key references public.jp_decks(deck_code),
 key text not null references public.research_deck_type(key)
);
alter table public.research_deck_type enable row level security;
alter table public.research_deck_rule enable row level security;
alter table public.research_deck_override enable row level security;
revoke all on public.research_deck_type,public.research_deck_rule,public.research_deck_override from public,anon,authenticated;
grant select,insert,update on public.research_deck_type,public.research_deck_rule to service_role;
grant select,insert,update,delete on public.research_deck_override to service_role;
create view public.research_builtin_deck_rules with(security_invoker=true) as
select * from (values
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
) v(key,label,jp,min_copies,base,stage);
revoke all on public.research_builtin_deck_rules from public,anon,authenticated;
grant select on public.research_builtin_deck_rules to service_role;
insert into public.research_deck_type(key,label) select key,label from public.research_builtin_deck_rules;

-- Rule save is atomic; existing category parent stays stable. Same-name matching is intentional unless exact print is selected.
create function public.research_rule_save(p_key text,p_label text,p_parent text,p_image_market text,p_image_id text,p_priority integer,p_enabled boolean,p_required jsonb,p_excluded jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare old_parent text; present boolean; img text; cond jsonb; item text; typ text; n integer;
begin
 if p_key is null or p_key !~ '^[a-z0-9-]{1,40}$' or p_key in ('mixed','unknown','pending') or p_label is null or length(trim(p_label)) not between 1 and 80 or p_priority not between 0 and 10000 or p_enabled is null then raise exception 'invalid rule';end if;
 select parent_key,true into old_parent,present from public.research_deck_type where key=p_key;
 if coalesce(present,false) and old_parent is distinct from p_parent then raise exception 'existing parent cannot change';end if;
 if p_parent is not null and (p_parent=p_key or not exists(select 1 from public.research_deck_type where key=p_parent and parent_key is null)) then raise exception 'invalid parent';end if;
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
create function public.research_override_save(p_deck text,p_key text) returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.jp_decks where deck_code=p_deck and total_cards=60) then raise exception 'unknown deck';end if;
 if p_key is null then delete from public.research_deck_override where deck_code=p_deck;
 else insert into public.research_deck_override(deck_code,key) values(p_deck,p_key) on conflict(deck_code) do update set key=excluded.key;end if;
 return jsonb_build_object('deck_code',p_deck,'key',p_key);
end $$;
create view public.research_deck_classified with(security_invoker=true) as
with used_decks as materialized(select deck_code,cards from public.jp_decks where total_cards=60),
raw as materialized(select d.deck_code,x->>'name_jp' jp,x->>'card_id' card_id,x->>'category' category,(x->>'count')::int copies,x->>'image_url' image from used_decks d cross join lateral jsonb_array_elements(d.cards) x),
names as materialized(select deck_code,jp,sum(copies)::int copies,min(image) image from raw where category='pke' group by deck_code,jp),
all_counts as materialized(select deck_code,kind,value,sum(copies)::int copies from (select deck_code,'name'::text kind,jp value,copies from raw union all select deck_code,'print',card_id,copies from raw) x where value is not null group by deck_code,kind,value),
counts as materialized(select deck_code,jsonb_object_agg(kind||':'||value,copies) counts from all_counts group by deck_code),
custom as materialized(
 select d.deck_code,r.key,t.label,r.priority score,t.image_url image
 from counts d cross join public.research_deck_rule r join public.research_deck_type t on t.key=r.key
 where r.enabled and not exists(select 1 from jsonb_array_elements(r.required) x where coalesce((d.counts->>((x->>'kind')||':'||(x->>'value')))::int,0)<(x->>'min')::int)
 and not exists(select 1 from jsonb_array_elements(r.excluded) x where coalesce((d.counts->>((x->>'kind')||':'||(x->>'value')))::int,0)>=(x->>'min')::int)
), builtin as materialized(
 select n.deck_code,r.key,t.label,n.copies*3+coalesce(b.copies,0)+coalesce(s.copies,0) score,coalesce(t.image_url,n.image) image
 from names n join public.research_builtin_deck_rules r on r.jp=n.jp join public.research_deck_type t on t.key=r.key
 left join names b on b.deck_code=n.deck_code and b.jp=r.base left join names s on s.deck_code=n.deck_code and s.jp=r.stage
 where n.copies>=r.min_copies and (r.base is null or coalesce(b.copies,0)>0)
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
 from used_decks d left join chosen c using(deck_code) left join diagnostics z using(deck_code) left join public.research_deck_override o using(deck_code)
)
select r.deck_code,r.leaf_key,coalesce(t.label,case when r.leaf_key='mixed' then '混合構築／待確認' else '尚未分類' end) leaf_label,
 coalesce(t.parent_key,r.leaf_key) group_key,coalesce(parent.label,t.label,case when r.leaf_key='mixed' then '混合構築／待確認' else '尚未分類' end) group_label,
 coalesce(parent.image_url,t.image_url,r.fallback_image) image,r.method,r.candidates
from resolved r left join public.research_deck_type t on t.key=r.leaf_key left join public.research_deck_type parent on parent.key=t.parent_key;
revoke all on public.research_deck_classified from public,anon,authenticated;
grant select on public.research_deck_classified to service_role;
create function public.research_deck_browser_v130(p_environment text,p_division text,p_type integer,p_group text,p_offset integer,p_subgroup text)
returns jsonb language sql stable security invoker set search_path='' as $$
with entries as materialized(
 select r.event_id,r.result_no,r.rank,r.deck_code,e.event_date,e.title,e.shop_name,e.division,e.prefecture,e.event_type,e.environment_id,c.group_key,c.group_label,c.leaf_key,c.leaf_label,c.image,c.method,c.candidates
 from public.jp_results r join public.research_deck_classified c using(deck_code) join public.research_event_environment e on e.event_id=r.event_id
 where (p_environment='' or (p_environment='unassigned' and e.environment_id is null) or e.environment_id::text=p_environment)
 and (p_division='' or e.division=p_division) and (p_type=0 or e.event_type=p_type)
), groups as (
 select group_key,min(group_label) label,coalesce(min(image),'') image,count(*) n,count(distinct event_id) events,count(*) filter(where rank=1) first_places from entries group by group_key order by n desc,group_key
), subs as (
 select leaf_key key,min(leaf_label) label,count(*) n from entries where group_key=p_group group by leaf_key order by n desc,leaf_key
), filtered as (
 select * from entries where (group_key=p_group or (p_group='pending' and group_key in ('mixed','unknown'))) and (p_subgroup='' or leaf_key=p_subgroup)
), page as (select * from filtered order by event_date desc,rank,event_id desc,result_no limit 36 offset greatest(p_offset,0))
select jsonb_build_object('total',(select count(*) from entries),'groups',coalesce((select jsonb_agg(to_jsonb(groups)) from groups),'[]'::jsonb),'subgroups',coalesce((select jsonb_agg(to_jsonb(subs)) from subs),'[]'::jsonb),'count',(select count(*) from filtered),'rows',coalesce((select jsonb_agg(to_jsonb(page)) from page),'[]'::jsonb));
$$;
create function public.research_deck_test(p_deck text) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('classification',to_jsonb(c),'cards',d.cards) from public.research_deck_classified c join public.jp_decks d using(deck_code) where c.deck_code=p_deck;
$$;
revoke all on function public.research_rule_save(text,text,text,text,text,integer,boolean,jsonb,jsonb),public.research_override_save(text,text),public.research_deck_browser_v130(text,text,integer,text,integer,text),public.research_deck_test(text) from public,anon,authenticated;
grant execute on function public.research_rule_save(text,text,text,text,text,integer,boolean,jsonb,jsonb),public.research_override_save(text,text),public.research_deck_browser_v130(text,text,integer,text,integer,text),public.research_deck_test(text) to service_role;

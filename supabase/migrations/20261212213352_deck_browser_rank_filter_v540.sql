-- Rank filtering is applied before counting and pagination. Preserve unfiltered group labels.
CREATE OR REPLACE FUNCTION analysis_private.research_deck_browser_rank_live_v540(p_environment text, p_division text, p_type integer, p_group text, p_offset integer, p_subgroup text, p_rank text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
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
 select * from entries where (group_key=p_group or (p_group='pending' and group_key in ('mixed','unknown'))) and (p_subgroup='' or leaf_key=p_subgroup) and (p_rank='' or (p_rank='1' and rank=1) or (p_rank='2' and rank=2) or (p_rank='4' and rank between 3 and 4) or (p_rank='8' and rank between 5 and 8) or (p_rank='16' and rank between 9 and 16) or (p_rank='other' and rank>16))
), page as (select * from filtered order by event_date desc,rank,event_id desc,result_no limit 36 offset greatest(p_offset,0))
select jsonb_build_object('total',(select count(*) from entries),'groups',coalesce((select jsonb_agg(to_jsonb(groups)) from groups),'[]'::jsonb),'subgroups',coalesce((select jsonb_agg(to_jsonb(subs)) from subs),'[]'::jsonb),'count',(select count(*) from filtered),'rows',coalesce((select jsonb_agg(to_jsonb(page)) from page),'[]'::jsonb));
$function$;
REVOKE ALL ON FUNCTION analysis_private.research_deck_browser_rank_live_v540(text,text,integer,text,integer,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION analysis_private.research_deck_browser_rank_live_v540(text,text,integer,text,integer,text,text) TO service_role;
CREATE OR REPLACE FUNCTION analysis_private.research_deck_browser_rank_cached_v540(p_environment text, p_division text, p_type integer, p_group text, p_offset integer, p_subgroup text, p_rank text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
with entries as materialized(
 select r.event_id,r.result_no,r.rank,r.deck_code,e.event_date,e.title,e.shop_name,e.division,e.prefecture,e.event_type,e.environment_id,c.group_key,c.group_label,c.leaf_key,c.leaf_label,c.image,c.method,c.candidates
 from public.jp_results r join analysis_private.research_classified_cache_v513 c using(deck_code) join public.research_event_environment e on e.event_id=r.event_id
 where (p_environment='' or (p_environment='unassigned' and e.environment_id is null) or e.environment_id::text=p_environment)
 and (p_division='' or e.division=p_division) and (p_type=0 or e.event_type=p_type)
), groups as (
 select group_key,min(group_label) label,coalesce(min(image),'') image,count(*) n,count(distinct event_id) events,count(*) filter(where rank=1) first_places from entries group by group_key order by n desc,group_key
), subs as (
 select leaf_key key,min(leaf_label) label,count(*) n from entries where group_key=p_group group by leaf_key order by n desc,leaf_key
), filtered as (
 select * from entries where (group_key=p_group or (p_group='pending' and group_key in ('mixed','unknown'))) and (p_subgroup='' or leaf_key=p_subgroup) and (p_rank='' or (p_rank='1' and rank=1) or (p_rank='2' and rank=2) or (p_rank='4' and rank between 3 and 4) or (p_rank='8' and rank between 5 and 8) or (p_rank='16' and rank between 9 and 16) or (p_rank='other' and rank>16))
), page as (select * from filtered order by event_date desc,rank,event_id desc,result_no limit 36 offset greatest(p_offset,0))
select jsonb_build_object('total',(select count(*) from entries),'groups',coalesce((select jsonb_agg(to_jsonb(groups)) from groups),'[]'::jsonb),'subgroups',coalesce((select jsonb_agg(to_jsonb(subs)) from subs),'[]'::jsonb),'count',(select count(*) from filtered),'rows',coalesce((select jsonb_agg(to_jsonb(page)) from page),'[]'::jsonb));
$function$;
REVOKE ALL ON FUNCTION analysis_private.research_deck_browser_rank_cached_v540(text,text,integer,text,integer,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION analysis_private.research_deck_browser_rank_cached_v540(text,text,integer,text,integer,text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.research_deck_browser_rank_v540(p_environment text,p_division text,p_type integer,p_group text,p_offset integer,p_subgroup text,p_rank text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF p_rank IS NULL OR p_rank NOT IN ('','1','2','4','8','16','other') THEN RAISE EXCEPTION 'Invalid rank filter'; END IF;
 IF p_rank='' THEN RETURN public.research_deck_browser_v513(p_environment,p_division,p_type,p_group,p_offset,p_subgroup); END IF;
 IF EXISTS (SELECT 1 FROM analysis_private.research_cache_state_v513 WHERE singleton AND deck_gen=deck_ready) THEN
 RETURN analysis_private.research_deck_browser_rank_cached_v540(p_environment,p_division,p_type,p_group,p_offset,p_subgroup,p_rank);
 END IF;
 RETURN analysis_private.research_deck_browser_rank_live_v540(p_environment,p_division,p_type,p_group,p_offset,p_subgroup,p_rank);
END; $$;
REVOKE ALL ON FUNCTION public.research_deck_browser_rank_v540(text,text,integer,text,integer,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.research_deck_browser_rank_v540(text,text,integer,text,integer,text,text) TO service_role;

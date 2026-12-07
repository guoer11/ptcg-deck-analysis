CREATE OR REPLACE FUNCTION public.research_trend_v2100(p_environment text, p_division text, p_periods jsonb, p_level text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
with periods as materialized (
 select ord::int idx,(v->>'start')::date start_date,(v->>'end')::date end_date
 from jsonb_array_elements(p_periods) with ordinality a(v,ord)
 where ord<=10 and (v->>'start')::date <= (v->>'end')::date and (v->>'end')::date <= (now() at time zone 'Asia/Tokyo')::date
), ranked as materialized (
 select p.idx,r.event_id,r.result_no,r.rank,r.points,r.deck_code,e.event_date
 from periods p join public.research_event_environment e on e.event_date between p.start_date and p.end_date
 join public.jp_results r using(event_id)
 where e.event_type=2 and r.rank between 1 and 16
 and (p_environment='' or (p_environment='unassigned' and e.environment_id is null) or e.environment_id::text=p_environment)
 and (p_division='' or e.division=p_division)
), classified as materialized (
 select c.* from public.research_tier_classified_v290 c where exists(select 1 from ranked r where r.deck_code=c.deck_code)
), included as materialized (
 select r.*,case when p_level='leaf' then c.leaf_key else c.group_key end group_key,
 case when p_level='leaf' then c.leaf_label else c.group_label end label,c.image
 from ranked r join classified c using(deck_code)
), grouped as (
 select i.idx,i.group_key,min(i.label) label,coalesce(max(f.image_url),max(t.image_url),min(i.image)) image,coalesce(max(f.secondary_image_url),max(t.secondary_image_url)) secondary_image,
 count(*) n,coalesce(sum(i.points) filter(where i.points>0),0) csp,count(*) filter(where i.rank=1) first_places,count(*) filter(where i.rank=2) second_places,count(*) filter(where i.rank<=4) top4,count(*) filter(where i.rank<=8) top8
 from included i left join public.research_deck_type t on t.key=i.group_key and not t.retired left join public.research_tier_family f on f.key=i.group_key and p_level<>'leaf' group by i.idx,i.group_key
), totals as (
 select idx,count(*) total,coalesce(sum(points) filter(where points>0),0) total_csp from included group by idx
), ranks as (
 select idx,count(*) rankings,count(distinct event_id) events,min(event_date) first_date,max(event_date) last_date from ranked group by idx
)
select jsonb_build_object('periods',coalesce(jsonb_agg(jsonb_build_object('start',p.start_date,'end',p.end_date,'events',coalesce(r.events,0),'rankings',coalesce(r.rankings,0),'total',coalesce(t.total,0),'total_csp',coalesce(t.total_csp,0),'first_date',r.first_date,'last_date',r.last_date,'groups',coalesce((select jsonb_agg(to_jsonb(g)-'idx' order by g.csp desc,g.n desc,g.group_key) from grouped g where g.idx=p.idx),'[]'::jsonb)) order by p.idx),'[]'::jsonb))
from periods p left join totals t using(idx) left join ranks r using(idx);
$function$
;
revoke all on function public.research_trend_v2100(text,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.research_trend_v2100(text,text,jsonb,text) to service_role;

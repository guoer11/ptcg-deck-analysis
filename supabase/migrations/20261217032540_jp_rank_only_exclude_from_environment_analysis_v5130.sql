-- Keep rank-only archives out of all deck/environment research scopes.
create or replace view public.research_event_environment with (security_invoker=true) as
select e.event_id,e.event_date,e.title,e.shop_name,e.division,e.prefecture,e.event_type,e.sync_state,
 env.id as environment_id,env.label as environment_label,env.effective_from
from public.jp_events e
left join lateral (
 select id,label,effective_from from public.research_environment
 where market_code='JP' and effective_from<=e.event_date order by effective_from desc limit 1
) env on true
where not e.results_only;

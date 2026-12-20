-- v5.13.5: stagger expensive refreshes and use a bounded, complete catalog snapshot for browsing.
-- The refresh functions already skip unchanged generations; no change to official issuance or mapping validation.
select cron.alter_job(job_id := (select jobid from cron.job where jobname='research-cache-v513'), schedule := '2-57/5 * * * *');
create or replace function public.research_search_v513(p_market text,p_query text,p_series text,p_family integer,p_category text,p_offset integer)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare s analysis_private.research_cache_state_v513; result jsonb;
begin
 select * into s from analysis_private.research_cache_state_v513 where singleton;
 if s.catalog_at is not null and s.catalog_ready=s.catalog_gen then
  return analysis_private.research_search_cached_v513(p_market,p_query,p_series,p_family,p_category,p_offset);
 end if;
 -- An atomic DELETE/INSERT refresh exposes the previous committed snapshot until commit.
 -- Only card browsing may use this bounded snapshot, with explicit freshness metadata.
 if s.catalog_at is not null and s.catalog_at >= current_timestamp - interval '10 minutes' then
  result:=analysis_private.research_search_cached_v513(p_market,p_query,p_series,p_family,p_category,p_offset);
  return result || jsonb_build_object('cache_stale',true,'cache_at',s.catalog_at);
 end if;
 return public.research_search(p_market,p_query,p_series,p_family,p_category,p_offset);
end $$;

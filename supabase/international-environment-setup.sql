begin;
alter table public.research_environment drop constraint research_environment_market_code_check;
alter table public.research_environment add constraint research_environment_market_code_check check (market_code in ('JP','TW','INT'));
insert into public.research_environment(market_code,effective_from,label,series_code,source_url) values ('INT','2026-09-26','30週年 30th Celebration','30TH','https://limitlesstcg.com/tournaments/579'),('INT','2026-11-20','綠寶石風暴 Delta Reign','DELTA','https://limitlesstcg.com/tournaments/574') on conflict (market_code,effective_from) do nothing;
commit;

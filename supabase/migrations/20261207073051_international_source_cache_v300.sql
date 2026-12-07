create table public.intl_labs_cache (
 cache_key text primary key check(length(cache_key) between 1 and 100),
 payload jsonb not null,
 fetched_at timestamptz not null default now()
);
alter table public.intl_labs_cache enable row level security;
revoke all on public.intl_labs_cache from public,anon,authenticated;
grant select,insert,update,delete on public.intl_labs_cache to service_role;
notify pgrst,'reload schema';

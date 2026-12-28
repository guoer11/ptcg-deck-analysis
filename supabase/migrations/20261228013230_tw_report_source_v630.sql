create table public.tw_report_source_v630 (
 event_id text primary key check (event_id ~ '^[0-9]{3,12}$'),
 facebook_url text not null check (char_length(facebook_url)<=1500 and facebook_url ~ '^https://(www\.)?facebook\.com/[^[:space:]<>]+$'),
 updated_at timestamptz not null default now()
);
alter table public.tw_report_source_v630 enable row level security;
revoke all on public.tw_report_source_v630 from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.tw_report_source_v630 to service_role;
comment on table public.tw_report_source_v630 is 'User supplied Facebook report links by official event ID; may precede actual report ingestion. Not verified results.';

create table public.tw_battle_report_v600 (
 event_id text primary key check (event_id ~ '^[0-9]{3,12}$'),
 event_date date not null,
 league text not null check (league in ('Great','Ultra','Premier','Master')),
 division text not null check (division in ('Open','Junior','Senior','Master')),
 venue text not null check (char_length(venue) between 1 and 150),
 region text not null check (char_length(region) between 1 and 30),
 title text not null check (char_length(title)<=250),
 capacity integer check (capacity>0),
 attendance integer check (attendance>=0 and (capacity is null or attendance<=capacity)),
 rows jsonb not null check (jsonb_typeof(rows)='array' and jsonb_array_length(rows) between 1 and 16),
 created_by uuid not null,
 created_at timestamptz not null default now()
);
alter table public.tw_battle_report_v600 enable row level security;
revoke all on table public.tw_battle_report_v600 from public,anon,authenticated,service_role;
grant select,insert on table public.tw_battle_report_v600 to service_role;
create index tw_battle_report_v600_league_date on public.tw_battle_report_v600(league,event_date,event_id);
comment on table public.tw_battle_report_v600 is 'Manually supplied Taiwan battle report archetypes; no player identity or complete decklist. One immutable report per verified schedule event.';

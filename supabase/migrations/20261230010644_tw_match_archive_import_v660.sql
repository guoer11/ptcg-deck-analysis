create table if not exists public.tw_match_archive_imports (
  tid text primary key check (tid ~ '^[0-9]{3,12}$'),
  title text not null,
  event_date date,
  league text check (league is null or league in ('Great','Ultra','Premier','Master')),
  division text check (division is null or division in ('Open','Junior','Senior','Master')),
  source_event_id text,
  source_status text,
  player_count integer not null default 0 check (player_count >= 0),
  round_count integer not null default 0 check (round_count >= 0),
  manual_deck_count integer not null default 0 check (manual_deck_count >= 0),
  official_deck_count integer not null default 0 check (official_deck_count >= 0),
  manual_decks jsonb not null default '[]'::jsonb check (jsonb_typeof(manual_decks) = 'array'),
  official_decks jsonb not null default '[]'::jsonb check (jsonb_typeof(official_decks) = 'array'),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  source_fingerprint text,
  imported_by uuid references auth.users(id) on delete set null,
  imported_at timestamptz not null default now(),
  last_imported_at timestamptz not null default now(),
  official_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists tw_match_archive_imports_event_date_idx
  on public.tw_match_archive_imports (event_date desc, tid);

alter table public.tw_match_archive_imports enable row level security;
revoke all on table public.tw_match_archive_imports from public, anon, authenticated;
grant all on table public.tw_match_archive_imports to service_role;

comment on table public.tw_match_archive_imports is
  'Private admin-managed imports of completed Taiwan match archives from ptcg-ranking. One row per TID; re-import updates the same row and retains separate manual/official deck snapshots.';
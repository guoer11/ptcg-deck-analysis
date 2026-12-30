create table public.tw_player_favorites (
 owner_id uuid not null references auth.users(id) on delete cascade,
 player_id text not null check (player_id ~ '^tw[0-9]{8}$'),
 created_at timestamptz not null default now(),
 primary key (owner_id, player_id)
);
alter table public.tw_player_favorites enable row level security;
revoke all on public.tw_player_favorites from public, anon, authenticated;
grant select, insert, delete on public.tw_player_favorites to service_role;
comment on table public.tw_player_favorites is
 'Per-user favorites for Taiwan players discovered from imported full match archives; accessed only through the authenticated tw-match-archive Edge Function.';

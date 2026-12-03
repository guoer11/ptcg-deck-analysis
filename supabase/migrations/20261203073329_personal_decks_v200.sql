create table public.personal_decks (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 name text not null check (length(trim(name)) between 1 and 100),
 source_code text check (source_code is null or source_code ~ '^[A-Za-z0-9]{6}(-[A-Za-z0-9]{6}){2}$'),
 cards jsonb not null default '[]'::jsonb check (jsonb_typeof(cards)='array' and octet_length(cards::text)<=100000 and jsonb_array_length(cards)<=120),
 updated_at timestamptz not null default now()
);
create index personal_decks_owner_updated_idx on public.personal_decks(owner_id,updated_at desc);
alter table public.personal_decks enable row level security;
revoke all on public.personal_decks from public,anon,authenticated;
grant select,insert,update,delete on public.personal_decks to authenticated;
create policy personal_decks_owner_admin on public.personal_decks for all to authenticated using ((select auth.uid())=owner_id and (select auth.jwt()->'app_metadata'->>'jp_analysis_admin')='true') with check ((select auth.uid())=owner_id and (select auth.jwt()->'app_metadata'->>'jp_analysis_admin')='true');
notify pgrst,'reload schema';

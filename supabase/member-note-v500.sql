-- Optional private administrator note for v5.0.0 member access.
alter table public.analysis_members add column if not exists note text not null default '' check (char_length(note) <= 80);

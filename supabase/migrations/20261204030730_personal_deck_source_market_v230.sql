alter table public.personal_decks add column if not exists source_market text not null default 'JP' check(source_market in ('JP','TW')); notify pgrst,'reload schema';

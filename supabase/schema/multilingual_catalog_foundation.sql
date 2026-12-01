-- Additive foundation only. No reads/writes or foreign keys against the legacy catalogs.
-- A gameplay identity is NOT a name or a particular printing.
create table public.catalog_card_identity (
 id uuid primary key default gen_random_uuid(),
 card_kind text check (card_kind in ('pokemon','trainer','energy','other')),
 game_data jsonb not null default '{}'::jsonb check (jsonb_typeof(game_data)='object'),
 verification_note text,
 created_at timestamptz not null default now()
);
create table public.catalog_card_name (
 identity_id uuid not null references public.catalog_card_identity(id),
 language_code text not null check (language_code ~ '^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$'),
 name text not null check (length(trim(name))>0),
 source_url text,
 primary key(identity_id,language_code)
);
-- Market and language are distinct. A product can have different release and legal dates.
create table public.catalog_product (
 id uuid primary key default gen_random_uuid(),
 market_code text not null check (market_code ~ '^[A-Z]{2,12}$'),
 language_code text not null check (language_code ~ '^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$'),
 source_system text not null check(length(trim(source_system))>0),
 source_product_id text not null check(length(trim(source_product_id))>0),
 series_code text,
 product_name text not null,
 product_kind text,
 release_date date,
 legal_from date,
 image_url text,
 source_url text,
 unique(market_code,language_code,source_system,source_product_id),
 unique(id,market_code,language_code)
);
-- An artwork group represents verified matching art; not necessarily the same foil/finish.
create table public.catalog_artwork (
 id uuid primary key default gen_random_uuid(),
 identity_id uuid not null references public.catalog_card_identity(id),
 evidence text not null check(length(trim(evidence))>0),
 unique(id,identity_id)
);
create table public.catalog_print (
 id uuid primary key default gen_random_uuid(),
 market_code text not null check (market_code ~ '^[A-Z]{2,12}$'),
 language_code text not null check (language_code ~ '^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$'),
 source_system text not null check(length(trim(source_system))>0),
 source_card_id text not null check(length(trim(source_card_id))>0),
 product_id uuid,
 identity_id uuid references public.catalog_card_identity(id),
 artwork_id uuid,
 name text not null,
 printed_series_code text,
 collector_number text,
 illustrator text,
 hp integer check(hp is null or hp>=0),
 regulation_mark text,
 rarity text,
 finish text,
 image_url text,
 source_url text,
 match_method text,
 match_evidence text,
 verified_at timestamptz,
 updated_at timestamptz not null default now(),
 unique(market_code,language_code,source_system,source_card_id),
 foreign key(product_id,market_code,language_code) references public.catalog_product(id,market_code,language_code),
 foreign key(artwork_id,identity_id) references public.catalog_artwork(id,identity_id),
 check(artwork_id is null or identity_id is not null),
 check(identity_id is null or (verified_at is not null and nullif(trim(match_method),'') is not null and nullif(trim(match_evidence),'') is not null))
);
create index catalog_print_identity_idx on public.catalog_print(identity_id);
create index catalog_print_product_idx on public.catalog_print(product_id);
create index catalog_print_artwork_idx on public.catalog_print(artwork_id);
create index catalog_print_series_idx on public.catalog_print(market_code,language_code,printed_series_code,collector_number);
create index catalog_product_release_idx on public.catalog_product(market_code,legal_from);
alter table public.catalog_card_identity enable row level security;
alter table public.catalog_card_name enable row level security;
alter table public.catalog_product enable row level security;
alter table public.catalog_artwork enable row level security;
alter table public.catalog_print enable row level security;
revoke all on public.catalog_card_identity,public.catalog_card_name,public.catalog_product,public.catalog_artwork,public.catalog_print from public,anon,authenticated;
grant select,insert,update,delete on public.catalog_card_identity,public.catalog_card_name,public.catalog_product,public.catalog_artwork,public.catalog_print to service_role;
comment on table public.catalog_print is 'Future multilingual print catalog. Legacy jp_card_catalog/tw_card_catalog are unchanged. Identity and artwork links must be verified; unmatched prints remain independent.';

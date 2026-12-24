-- Independent local collector inbox. No official network requests in this module.
begin;
create schema jp_local_ingest;
revoke all on schema jp_local_ingest from public,anon,authenticated;
grant usage on schema jp_local_ingest to service_role;
create table jp_local_ingest.devices (
 token_hash text primary key check(token_hash ~ '^[0-9a-f]{64}$'),
 label text not null default 'Local collector',
 active boolean not null default true,
 expires_at timestamptz not null default now()+interval '365 days',
 created_at timestamptz not null default now()
);
create table jp_local_ingest.batches (
 receipt uuid primary key default gen_random_uuid(),
 device_hash text not null references jp_local_ingest.devices(token_hash),
 fingerprint text not null,
 from_date date not null, to_date date not null,
 created_at timestamptz not null default now(),
 unique(device_hash,fingerprint)
);
create table jp_local_ingest.jobs (
 receipt uuid not null references jp_local_ingest.batches(receipt) on delete cascade,
 event_id bigint not null,
 payload jsonb,
 row_count integer not null check(row_count between 1 and 64),
 state text not null default 'queued' check(state in ('queued','retry','imported','skipped','review','failed')),
 reason text, missing_decks integer,
 attempts integer not null default 0,
 next_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(receipt,event_id)
);
create index jp_local_jobs_due on jp_local_ingest.jobs(next_at,receipt,event_id) where state in ('queued','retry');
alter table jp_local_ingest.devices enable row level security;
alter table jp_local_ingest.batches enable row level security;
alter table jp_local_ingest.jobs enable row level security;
revoke all on all tables in schema jp_local_ingest from public,anon,authenticated;
grant select on jp_local_ingest.devices to service_role;
grant select,insert on jp_local_ingest.batches,jp_local_ingest.jobs to service_role;
-- Locking SELECT requires UPDATE privileges on the device table. No grant to end users.
grant update on jp_local_ingest.devices to service_role;

create function jp_local_ingest.cutoff() returns date language sql stable set search_path='' as $$
 select min(effective_from) from (
  select distinct effective_from from public.research_environment
  where market_code='JP' and effective_from<=(now() at time zone 'Asia/Tokyo')::date
  order by effective_from desc limit 2
 ) t
$$;
revoke all on function jp_local_ingest.cutoff() from public,anon,authenticated;
grant execute on function jp_local_ingest.cutoff() to service_role;

create function public.jp_local_receipt_v030(p_key text,p_receipt uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare b record; summary jsonb;
begin
 if not exists(select 1 from jp_local_ingest.devices where token_hash=p_key and active and expires_at>now()) then
  return jsonb_build_object('ok',false,'error','device_not_paired');
 end if;
 select * into b from jp_local_ingest.batches where receipt=p_receipt and device_hash=p_key;
 if not found then return jsonb_build_object('ok',false,'error','receipt_not_found'); end if;
 select jsonb_build_object(
  'ok',true,'receipt',b.receipt,'from',b.from_date,'to',b.to_date,'date_range_verified',false,
  'events',count(*),'rows',coalesce(sum(row_count),0),
  'queued',count(*) filter(where state in ('queued','retry')),
  'imported',count(*) filter(where state='imported'),'skipped',count(*) filter(where state='skipped'),
  'review',count(*) filter(where state='review'),'failed',count(*) filter(where state='failed'),
  'missing_decks',coalesce(sum(missing_decks),0),
  'items',coalesce(jsonb_agg(jsonb_build_object('event_id',event_id,'state',state,'reason',reason,'missing_decks',missing_decks) order by event_id),'[]'::jsonb)
 ) into summary from jp_local_ingest.jobs where receipt=b.receipt;
 return summary;
end $$;
revoke all on function public.jp_local_receipt_v030(text,uuid) from public,anon,authenticated;
grant execute on function public.jp_local_receipt_v030(text,uuid) to service_role;

create function public.jp_local_submit_v030(p_key text,p_batch jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare a date; b date; keep_from date; doc jsonb; e jsonb; rows jsonb; r jsonb; p jsonb; n int; total int; eid bigint; ids bigint[]:='{}'; normalized jsonb:='[]'; clean_rows jsonb; clean_event jsonb; canonical jsonb; digest text; rec uuid;
begin
 -- Serialize concurrent submissions and cap retained payload before accepting.
 perform 1 from jp_local_ingest.devices where token_hash=p_key and active and expires_at>now() for update;
 if not found then return jsonb_build_object('ok',false,'error','device_not_paired'); end if;
 if jsonb_typeof(p_batch) is distinct from 'object' or octet_length(p_batch::text)>1048576
  or p_batch->>'format' is distinct from 'jp-local-preview-v1' or p_batch->'authorized_source' is distinct from 'true'::jsonb
  or coalesce(p_batch->>'from','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  or coalesce(p_batch->>'to','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  or jsonb_typeof(p_batch->'events') is distinct from 'array' then raise exception 'invalid batch'; end if;
 a:=(p_batch->>'from')::date; b:=(p_batch->>'to')::date; keep_from:=jp_local_ingest.cutoff();
 if keep_from is null or a>b or b>(now() at time zone 'Asia/Tokyo')::date or a<keep_from or b-a>90 or jsonb_array_length(p_batch->'events') not between 1 and 40 then raise exception 'invalid date or batch size'; end if;
 for doc in select value from jsonb_array_elements(p_batch->'events') loop
  e:=doc->'event'; rows:=doc->'rows';
  if doc->>'status' is distinct from 'complete' or jsonb_typeof(e) is distinct from 'object'
   or coalesce(e->>'event_id','') !~ '^[1-9][0-9]{0,11}$'
   or jsonb_typeof(e->'event_id') is distinct from 'number'
   or coalesce(e->>'event_date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
   or coalesce(e->>'event_type','') not in ('1','2')
   or jsonb_typeof(e->'event_type') is distinct from 'number'
   or jsonb_typeof(rows) is distinct from 'array'
   or jsonb_typeof(doc->'pages') is distinct from 'array'
   or coalesce(doc->>'source_count','') !~ '^[0-9]{1,2}$'
   or coalesce(doc->>'per_page','') !~ '^[0-9]{1,2}$' then raise exception 'invalid event'; end if;
  eid:=(e->>'event_id')::bigint; n:=(doc->>'source_count')::int;
  if eid=any(ids) or (e->>'event_date')::date not between a and b or n not between 1 and 64 or n<>jsonb_array_length(rows)
    or (doc->>'per_page')::int not between 1 and 64
    or doc->>'source_url' is distinct from ('https://players.pokemon-card.com/event/detail/'||eid||'/result') then raise exception 'invalid event coverage'; end if;
  ids:=array_append(ids,eid);
  if exists(select 1 from unnest(array['title','division','prefecture','shop_name']) k where jsonb_typeof(e->k) is distinct from 'string' or char_length(e->>k)>300)
   or coalesce(btrim(e->>'title'),'')='' or coalesce(btrim(e->>'division'),'')=''
   or (e->>'capacity' is not null and (jsonb_typeof(e->'capacity') is distinct from 'number' or e->>'capacity' !~ '^[1-9][0-9]{0,5}$' or (e->>'capacity')::int>100000))
   then raise exception 'invalid event metadata'; end if;
  total:=0;
  for p in select value from jsonb_array_elements(doc->'pages') loop
   if coalesce(p->>'offset','') !~ '^[0-9]{1,2}$' or coalesce(p->>'rows','') !~ '^[0-9]{1,2}$'
    or (p->>'offset')::int<>total or (p->>'rows')::int<>least((doc->>'per_page')::int,n-total) or (p->>'rows')::int<1 then raise exception 'incomplete pages'; end if;
   total:=total+(p->>'rows')::int;
  end loop;
  if total<>n then raise exception 'incomplete pages'; end if;
  if exists(select 1 from jsonb_array_elements(rows) x where
    jsonb_typeof(x->'player_id') is distinct from 'string' or coalesce(x->>'player_id','') !~ '^[0-9]{10}$'
    or jsonb_typeof(x->'name') is distinct from 'string' or char_length(btrim(coalesce(x->>'name',''))) not between 1 and 120
    or jsonb_typeof(x->'rank') is distinct from 'number' or coalesce(x->>'rank','') !~ '^[1-9][0-9]{0,5}$' or (x->>'rank')::int>100000
    or (x->>'points' is not null and (jsonb_typeof(x->'points') is distinct from 'number' or x->>'points' !~ '^[0-9]{1,9}$'))
    or not(x ? 'deck_code') or (x->>'deck_code' is not null and (jsonb_typeof(x->'deck_code') is distinct from 'string' or x->>'deck_code' !~ '^[A-Za-z0-9]{6}(-[A-Za-z0-9]{6}){2}$'))
    or (x->>'deck_code' is null and x->>'deck_status' is distinct from 'unpublished')
    or (x->>'deck_code' is not null and x->>'deck_status' is distinct from 'linked')
  ) or (select count(distinct x->>'player_id') from jsonb_array_elements(rows) x)<>n then raise exception 'invalid player or deck data'; end if;
  clean_event:=jsonb_build_object('event_id',eid,'event_date',e->>'event_date','event_type',(e->>'event_type')::int,'title',e->>'title','division',e->>'division','prefecture',e->>'prefecture','shop_name',e->>'shop_name','capacity',(e->>'capacity')::int);
  select jsonb_agg(jsonb_build_object('player_id',x->>'player_id','name',btrim(x->>'name'),'rank',(x->>'rank')::int,'point',(x->>'points')::int,'deck_id',x->>'deck_code') order by ordinality) into clean_rows from jsonb_array_elements(rows) with ordinality t(x,ordinality);
  normalized:=normalized||jsonb_build_array(jsonb_build_object('event',clean_event,'rows',clean_rows,'source_count',n));
 end loop;
 select jsonb_build_object('from',a,'to',b,'events',jsonb_agg(x order by (x->'event'->>'event_id')::bigint)) into canonical from jsonb_array_elements(normalized) x;
 digest:=encode(sha256(convert_to(canonical::text,'UTF8')),'hex');
 select receipt into rec from jp_local_ingest.batches where device_hash=p_key and fingerprint=digest;
 if found then return public.jp_local_receipt_v030(p_key,rec); end if;
 if (select count(*) from jp_local_ingest.batches where device_hash=p_key and created_at>now()-interval '1 day')>=12
  or (select count(*) from jp_local_ingest.jobs where state in ('queued','retry'))+jsonb_array_length(normalized)>400
  or (select coalesce(sum(pg_column_size(payload)),0) from jp_local_ingest.jobs)+pg_column_size(normalized)>8388608 then
  return jsonb_build_object('ok',false,'error','queue_limit');
 end if;
 insert into jp_local_ingest.batches(device_hash,fingerprint,from_date,to_date) values(p_key,digest,a,b) returning receipt into rec;
 insert into jp_local_ingest.jobs(receipt,event_id,payload,row_count)
 select rec,(x->'event'->>'event_id')::bigint,x,(x->>'source_count')::int from jsonb_array_elements(normalized) x;
 return public.jp_local_receipt_v030(p_key,rec);
end $$;
revoke all on function public.jp_local_submit_v030(text,jsonb) from public,anon,authenticated;
grant execute on function public.jp_local_submit_v030(text,jsonb) to service_role;

create function jp_local_ingest.process_due(p_limit integer default 5) returns integer language plpgsql security invoker set search_path='' as $$
declare j record; e jsonb; rows jsonb; standings jsonb; old public.jp_events%rowtype; exists_old boolean; reason_code text; result_state text; missing integer; processed integer:=0; keep_from date;
begin
 keep_from:=jp_local_ingest.cutoff();
 for j in select * from jp_local_ingest.jobs where state in ('queued','retry') and next_at<=now() order by next_at,receipt,event_id limit greatest(1,least(p_limit,5)) for update skip locked loop
  begin
   e:=j.payload->'event'; rows:=j.payload->'rows'; missing:=null; reason_code:=null; result_state:='imported';
   perform pg_catalog.pg_advisory_xact_lock(j.event_id);
   select * into old from public.jp_events where event_id=j.event_id for update; exists_old:=found;
   if not exists(select 1 from jp_local_ingest.batches b join jp_local_ingest.devices d on d.token_hash=b.device_hash where b.receipt=j.receipt and d.active and d.expires_at>now()) then
    result_state:='review';reason_code:='device_revoked';
   elsif keep_from is null or (e->>'event_date')::date<keep_from then
    result_state:='review';reason_code:='outside_retention';
   elsif exists_old and (old.results_only or old.source_kind<>'live') then
    result_state:='skipped';reason_code:='historical_or_nonlive';
   elsif exists_old then
    -- Existing results are never overwritten by the new import path.
    if old.event_date<>(e->>'event_date')::date or old.event_type<>(e->>'event_type')::int
     or exists((select (x->>'rank')::int,(x->>'point')::int,x->>'deck_id' from jsonb_array_elements(rows) x
      except all select rank,points,deck_code from public.jp_results where event_id=j.event_id)
      union all (select rank,points,deck_code from public.jp_results where event_id=j.event_id
      except all select (x->>'rank')::int,(x->>'point')::int,x->>'deck_id' from jsonb_array_elements(rows) x)) then
     result_state:='review';reason_code:='existing_snapshot_differs';
    else
     result_state:='skipped';reason_code:='existing_snapshot_preserved';
    end if;
   else
    select jsonb_agg(jsonb_build_object('rank',(x->>'rank')::int,'points',(x->>'point')::int,'deck_code',x->>'deck_id') order by ordinality) into standings from jsonb_array_elements(rows) with ordinality t(x,ordinality);
    perform public.jp_save_event_v010(e,standings);
    perform public.jp_player_save_v590(j.event_id,rows);
    select count(distinct r.deck_code) into missing from public.jp_results r where r.event_id=j.event_id and r.deck_code is not null and not exists(select 1 from public.jp_decks d where d.deck_code=r.deck_code and d.total_cards=60);
    update public.jp_events set sync_state=case when missing=0 then 'complete' else 'partial' end,sync_error=case when missing=0 then null else '仍有公開牌組待補' end,last_sync_at=now() where event_id=j.event_id;
    reason_code:=case when missing=0 then 'cached_or_unpublished' else 'deck_cards_pending' end;
   end if;
   update jp_local_ingest.jobs set state=result_state,reason=reason_code,missing_decks=missing,attempts=attempts+1,updated_at=now(),payload=case when result_state in ('imported','skipped') then null else payload end where receipt=j.receipt and event_id=j.event_id;
  exception when others then
   -- The subtransaction rolls back both official result and player-history changes.
   update jp_local_ingest.jobs set state=case when attempts+1>=3 then 'failed' else 'retry' end,
    reason='transaction_'||SQLSTATE,attempts=attempts+1,next_at=now()+interval '5 minutes'*(attempts+1),updated_at=now() where receipt=j.receipt and event_id=j.event_id;
  end;
  processed:=processed+1;
 end loop;
 -- Expire unprocessed jobs rather than retain raw player IDs indefinitely.
 update jp_local_ingest.jobs set state='failed',reason='payload_expired',payload=null,updated_at=now()
  where payload is not null and state in ('queued','retry') and updated_at<now()-interval '3 days';
 update jp_local_ingest.jobs set payload=null where payload is not null and state in ('review','failed') and updated_at<now()-interval '3 days';
 delete from jp_local_ingest.batches b where b.created_at<now()-interval '30 days' and not exists(select 1 from jp_local_ingest.jobs pending_job where pending_job.receipt=b.receipt and pending_job.state in ('queued','retry'));
 return processed;
end $$;
revoke all on function jp_local_ingest.process_due(integer) from public,anon,authenticated,service_role;
commit;

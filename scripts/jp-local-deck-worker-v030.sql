-- Independent deck completion for successfully imported local event snapshots.
create table jp_local_ingest.deck_worker (
 singleton boolean primary key default true check(singleton),
 paused boolean not null default false,
 reason text,
 ticket_hash text,
 ticket_until timestamptz,
 lease uuid,
 lease_until timestamptz,
 codes text[] not null default '{}',
 batch_limit integer not null default 1,
 last_request_id bigint,
 last_run_at timestamptz,
 last_done_at timestamptz,
 last_saved integer not null default 0
);
insert into jp_local_ingest.deck_worker(singleton) values(true);
alter table jp_local_ingest.deck_worker enable row level security;
revoke all on jp_local_ingest.deck_worker from public,anon,authenticated;
grant select,update on jp_local_ingest.deck_worker to service_role;
grant update(missing_decks) on jp_local_ingest.jobs to service_role;

create view jp_local_ingest.deck_events with (security_invoker=true) as
 select distinct e.event_id
 from public.jp_events e
 join jp_local_ingest.jobs j on j.event_id=e.event_id
 join jp_local_ingest.batches b on b.receipt=j.receipt
 join jp_local_ingest.devices d on d.token_hash=b.device_hash
 where (j.state='imported' or (j.state='skipped' and j.reason='existing_snapshot_preserved'))
 and d.active and d.expires_at>now()
 and e.source_kind='live' and not e.results_only and e.event_date>=jp_local_ingest.cutoff();
revoke all on jp_local_ingest.deck_events from public,anon,authenticated;
grant select on jp_local_ingest.deck_events to service_role;
create view jp_local_ingest.deck_missing with (security_invoker=true) as
 select r.deck_code,min(r.event_id) as first_event
 from public.jp_results r join jp_local_ingest.deck_events e using(event_id)
 where r.deck_code ~ '^[A-Za-z0-9]{6}(-[A-Za-z0-9]{6}){2}$'
 and not exists(select 1 from public.jp_decks d where d.deck_code=r.deck_code and d.total_cards=60)
 group by r.deck_code;
revoke all on jp_local_ingest.deck_missing from public,anon,authenticated;
grant select on jp_local_ingest.deck_missing to service_role;

create function jp_local_ingest.deck_dispatch(p_limit integer default 8) returns bigint language plpgsql security invoker set search_path='' as $$
declare w jp_local_ingest.deck_worker%rowtype; token text; rid bigint;
begin
 select * into w from jp_local_ingest.deck_worker where singleton for update;
 if w.paused then return null; end if;
 if w.lease is not null or w.ticket_hash is not null then
  if greatest(coalesce(w.lease_until,'-infinity'),coalesce(w.ticket_until,'-infinity'))>now() then return null; end if;
  update jp_local_ingest.deck_worker set paused=true,reason='worker_expired_manual_review',ticket_hash=null,ticket_until=null,lease=null,lease_until=null,codes='{}' where singleton;
  return null;
 end if;
 if not exists(select 1 from jp_local_ingest.deck_missing) then return null; end if;
 token:=encode(extensions.gen_random_bytes(32),'hex');
 update jp_local_ingest.deck_worker set ticket_hash=encode(sha256(convert_to(token,'UTF8')),'hex'),
 ticket_until=now()+interval '2 minutes',batch_limit=greatest(1,least(coalesce(p_limit,1),8)),last_run_at=now(),reason=null,last_saved=0 where singleton;
 select net.http_post(url:='https://gizxguchmaatxaopfnxo.supabase.co/functions/v1/jp-local-deck-worker',
 body:='{}'::jsonb,headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||token),timeout_milliseconds:=110000) into rid;
 update jp_local_ingest.deck_worker set last_request_id=rid where singleton;
 return rid;
end $$;
revoke all on function jp_local_ingest.deck_dispatch(integer) from public,anon,authenticated,service_role;

create function public.jp_local_deck_claim_v030(p_hash text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare w jp_local_ingest.deck_worker%rowtype; lid uuid; chosen text[];
begin
 select * into w from jp_local_ingest.deck_worker where singleton for update;
 if w.paused or w.ticket_hash is null or w.ticket_hash is distinct from p_hash or w.ticket_until<=now() or w.lease is not null then
 return jsonb_build_object('ok',false); end if;
 select coalesce(array_agg(deck_code order by first_event,deck_code),'{}') into chosen
 from (select deck_code,first_event from jp_local_ingest.deck_missing order by first_event,deck_code limit w.batch_limit) s;
 lid:=gen_random_uuid();
 update jp_local_ingest.deck_worker set ticket_hash=null,ticket_until=null,lease=lid,lease_until=now()+interval '3 minutes',codes=chosen where singleton;
 return jsonb_build_object('ok',true,'lease',lid,'codes',to_jsonb(chosen));
end $$;
revoke all on function public.jp_local_deck_claim_v030(text) from public,anon,authenticated;
grant execute on function public.jp_local_deck_claim_v030(text) to service_role;

create function public.jp_local_deck_store_v030(p_lease uuid,p_code text,p_cards jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare w jp_local_ingest.deck_worker%rowtype; n integer;
begin
 select * into w from jp_local_ingest.deck_worker where singleton for update;
 if w.paused or w.lease is distinct from p_lease or w.lease_until<=now() or not coalesce(p_code=any(w.codes),false) then raise exception 'invalid worker lease'; end if;
 if not exists(select 1 from jp_local_ingest.deck_missing where deck_code=p_code) then return jsonb_build_object('ok',true,'inserted',0); end if;
 if jsonb_typeof(p_cards) is distinct from 'array' or jsonb_array_length(p_cards) not between 1 and 60 or octet_length(p_cards::text)>65536 then raise exception 'invalid cards'; end if;
 if exists(select 1 from jsonb_array_elements(p_cards) c where
  coalesce(c->>'card_id','') !~ '^[0-9]+$' or jsonb_typeof(c->'count') is distinct from 'number'
  or coalesce(c->>'count','') !~ '^[1-9][0-9]?$' or (c->>'count')::int>60
  or coalesce(c->>'name_jp','')='' or coalesce(c->>'full_name','')=''
  or coalesce(c->>'category','') not in ('pke','gds','tool','tech','sup','sta','ene','ajs')
  or coalesce(c->>'image_url','') not like 'https://www.pokemon-card.com/assets/images/card_images/%')
  or (select sum((c->>'count')::int) from jsonb_array_elements(p_cards) c)<>60 then raise exception 'invalid 60-card list'; end if;
 insert into public.jp_decks(deck_code,cards,total_cards,source_kind,updated_at) values(p_code,p_cards,60,'live',now()) on conflict(deck_code) do nothing;
 get diagnostics n=row_count;
 if not exists(select 1 from public.jp_decks where deck_code=p_code and total_cards=60) then raise exception 'existing invalid cache'; end if;
 update jp_local_ingest.deck_worker set last_saved=last_saved+n where singleton;
 return jsonb_build_object('ok',true,'inserted',n);
end $$;
revoke all on function public.jp_local_deck_store_v030(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.jp_local_deck_store_v030(uuid,text,jsonb) to service_role;

create function public.jp_local_deck_finish_v030(p_lease uuid,p_reason text default null) returns jsonb language plpgsql security invoker set search_path='' as $$
declare w jp_local_ingest.deck_worker%rowtype; updated integer;
begin
 select * into w from jp_local_ingest.deck_worker where singleton for update;
 if w.lease is distinct from p_lease or w.lease_until<=now() then raise exception 'invalid worker lease'; end if;
 -- Reconcile only imported local events, without changing their rankings or players.
 with counts as (
  select e.event_id,count(distinct r.deck_code) filter(where r.deck_code is not null and d.deck_code is null)::int as missing
  from jp_local_ingest.deck_events e join public.jp_results r using(event_id)
  left join public.jp_decks d on d.deck_code=r.deck_code and d.total_cards=60 group by e.event_id
 )
 update public.jp_events e set sync_state=case when c.missing=0 then 'complete' else 'partial' end,
 sync_error=case when c.missing=0 then null else '仍有公開牌組待補' end,last_sync_at=now()
 from counts c where e.event_id=c.event_id and (e.sync_state is distinct from case when c.missing=0 then 'complete' else 'partial' end or e.sync_error is distinct from case when c.missing=0 then null else '仍有公開牌組待補' end);
 get diagnostics updated=row_count;
 update jp_local_ingest.jobs j set missing_decks=(select count(distinct r.deck_code)::int from public.jp_results r where r.event_id=j.event_id and r.deck_code is not null and not exists(select 1 from public.jp_decks d where d.deck_code=r.deck_code and d.total_cards=60))
 where (j.state='imported' or (j.state='skipped' and j.reason='existing_snapshot_preserved')) and exists(select 1 from jp_local_ingest.deck_events e where e.event_id=j.event_id);
 update jp_local_ingest.deck_worker set paused=p_reason is not null,reason=left(p_reason,100),lease=null,lease_until=null,codes='{}',last_done_at=now() where singleton;
 return jsonb_build_object('ok',true,'saved',w.last_saved,'updated_events',updated,'paused',p_reason is not null);
end $$;
revoke all on function public.jp_local_deck_finish_v030(uuid,text) from public,anon,authenticated;
grant execute on function public.jp_local_deck_finish_v030(uuid,text) to service_role;

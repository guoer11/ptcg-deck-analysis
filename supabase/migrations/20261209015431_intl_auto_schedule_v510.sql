-- International auto update: private scheduling credentials, service-role-only state and leases.
create table public.intl_auto_state_v510(
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 next_run_at timestamptz not null default now(),
 request_seq bigint not null default 0,
 calendar_requested boolean not null default false,
 run_requested boolean not null default false,
 runtime jsonb not null default '{}'::jsonb,
 dispatched_at timestamptz,
 last_request_id bigint
);
alter table public.intl_auto_state_v510 enable row level security;
revoke all on public.intl_auto_state_v510 from public,anon,authenticated,service_role;
grant select,update on public.intl_auto_state_v510 to service_role;
insert into public.intl_auto_state_v510(singleton) values(true);
create table public.intl_auto_leases_v510(
 cache_key text primary key,
 token uuid not null,
 expires_at timestamptz not null
);
alter table public.intl_auto_leases_v510 enable row level security;
revoke all on public.intl_auto_leases_v510 from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.intl_auto_leases_v510 to service_role;
create table analysis_private.intl_auto_auth_v510(singleton boolean primary key check(singleton),token_hash text not null);
alter table analysis_private.intl_auto_auth_v510 enable row level security;
revoke all on analysis_private.intl_auto_auth_v510 from public,anon,authenticated,service_role;
grant select on analysis_private.intl_auto_auth_v510 to service_role;
create policy intl_auto_auth_read_v510 on analysis_private.intl_auto_auth_v510 for select to service_role using(singleton);
do $$
declare s text:=encode(extensions.gen_random_bytes(32),'hex');
begin
 perform vault.create_secret(s,'intl_auto_worker_v510','International schedule worker token');
 insert into analysis_private.intl_auto_auth_v510 values(true,encode(extensions.digest(s,'sha256'),'hex'));
end;
$$;
create function public.intl_auto_verify_v510(p_token text) returns boolean language sql stable security invoker set search_path='' as $$
 select coalesce(length(p_token)=64 and exists(select 1 from analysis_private.intl_auto_auth_v510 where singleton and token_hash=encode(extensions.digest(p_token,'sha256'),'hex')),false);
$$;
create function public.intl_auto_claim_v510(p_key text) returns text language plpgsql security invoker set search_path='' as $$
declare t uuid:=gen_random_uuid(); got uuid;
begin
 if p_key is null or length(p_key)>150 then return null;end if;
 insert into public.intl_auto_leases_v510(cache_key,token,expires_at) values(p_key,t,now()+interval '150 seconds')
 on conflict(cache_key) do update set token=excluded.token,expires_at=excluded.expires_at where intl_auto_leases_v510.expires_at<=now()
 returning token into got;
 return got::text;
end;
$$;
create function public.intl_auto_release_v510(p_key text,p_token text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 delete from public.intl_auto_leases_v510 where cache_key=p_key and token::text=p_token;
 return found;
end;
$$;
create function public.intl_auto_control_v510(p_op text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare v public.intl_auto_state_v510;
begin
 if p_op not in ('enable','disable','calendar','run') then raise exception 'Invalid action';end if;
 update public.intl_auto_state_v510 set enabled=case p_op when 'enable' then true when 'disable' then false else enabled end,
 request_seq=request_seq+1,
 calendar_requested=case p_op when 'disable' then false when 'calendar' then true else calendar_requested end,
 run_requested=case p_op when 'disable' then false when 'run' then true else run_requested end,
 next_run_at=case when p_op='disable' then next_run_at else now() end where singleton returning * into v;
 return to_jsonb(v);
end;
$$;
create function public.intl_auto_save_v510(p_seq bigint,p_runtime jsonb,p_next timestamptz) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 update public.intl_auto_state_v510 set runtime=p_runtime,
 next_run_at=case when request_seq=p_seq then greatest(now()+interval '1 minute',p_next) else least(next_run_at,now()) end,
 calendar_requested=case when request_seq=p_seq then false else calendar_requested end,
 run_requested=case when request_seq=p_seq then false else run_requested end where singleton;
 return found;
end;
$$;
revoke all on function public.intl_auto_verify_v510(text),public.intl_auto_claim_v510(text),public.intl_auto_release_v510(text,text),public.intl_auto_control_v510(text),public.intl_auto_save_v510(bigint,jsonb,timestamptz) from public,anon,authenticated;
grant execute on function public.intl_auto_verify_v510(text),public.intl_auto_claim_v510(text),public.intl_auto_release_v510(text,text),public.intl_auto_control_v510(text),public.intl_auto_save_v510(bigint,jsonb,timestamptz) to service_role;
create function analysis_private.intl_auto_dispatch_v510() returns bigint language plpgsql security invoker set search_path='' as $$
declare s public.intl_auto_state_v510; secret text; rid bigint;
begin
 if not pg_try_advisory_xact_lock(510,20261209) then return null;end if;
 select * into s from public.intl_auto_state_v510 where singleton for update;
 if not (s.enabled or s.calendar_requested or s.run_requested) or s.next_run_at>now() then return null;end if;
 if s.dispatched_at>now()-interval '4 minutes' then return null;end if;
 select decrypted_secret into secret from vault.decrypted_secrets where name='intl_auto_worker_v510';
 if secret is null then raise exception 'Worker credential missing';end if;
 select net.http_post(url:='https://gizxguchmaatxaopfnxo.supabase.co/functions/v1/international-research',headers:=jsonb_build_object('Content-Type','application/json','x-intl-worker',secret),body:='{"action":"auto_tick"}'::jsonb,timeout_milliseconds:=90000) into rid;
 update public.intl_auto_state_v510 set dispatched_at=now(),last_request_id=rid,next_run_at=now()+interval '10 minutes' where singleton;
 return rid;
end;
$$;
revoke all on function analysis_private.intl_auto_dispatch_v510() from public,anon,authenticated,service_role;
select cron.schedule('intl-auto-dispatch-v510','*/5 * * * *','select analysis_private.intl_auto_dispatch_v510();');


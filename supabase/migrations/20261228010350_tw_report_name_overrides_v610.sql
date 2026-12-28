alter table public.tw_battle_report_v600 add column name_overrides jsonb not null default '{}'::jsonb check (jsonb_typeof(name_overrides)='object');
grant update(name_overrides) on public.tw_battle_report_v600 to service_role;
create function public.tw_report_rename_v610(p_event_id text,p_slot integer,p_name text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_event_id is null or p_event_id !~ '^[0-9]{3,12}$' or p_slot is null or p_slot<0 or p_slot>15 or (p_name is not null and (char_length(btrim(p_name)) not between 1 and 80 or p_name ~ '[[:cntrl:]<>]')) then raise exception 'invalid name or slot'; end if;
 update public.tw_battle_report_v600
 set name_overrides=case when p_name is null or btrim(p_name)=rows->p_slot->>'archetype' then name_overrides-p_slot::text else jsonb_set(name_overrides,array[p_slot::text],to_jsonb(btrim(p_name)),true) end
 where event_id=p_event_id and p_slot<jsonb_array_length(rows);
 return found;
end;
$$;
revoke all on function public.tw_report_rename_v610(text,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.tw_report_rename_v610(text,integer,text) to service_role;
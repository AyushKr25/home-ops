-- A reserved slot stays private until the administrator confirms the worker.
create policy approved_visit on public.bookings as restrictive for select to authenticated
using ((select homeops_private.worker()) is null or status in ('assigned','in_progress','completed'));
create policy worker_materials on public.service_materials for select to authenticated using (
 (select homeops_private.worker()) is not null
 and service_id in (select service_id from public.bookings)
 and inventory_item_id in (select id from public.inventory_items)
);
-- Business contact details must never advertise a retired login.
update public.businesses set email=null where email like '%@homeops.demo';
-- Empty strings in optional time fields have the same meaning as no break.
create function homeops_private.check_calendar() returns trigger language plpgsql set search_path='' as $$
declare entry jsonb;
begin
 if not exists(select from pg_timezone_names where name=new.timezone) then raise exception 'Unknown timezone'; end if;
 for entry in select value from jsonb_each(new.working_hours) loop
  if (entry->>'is_working')::boolean and
    (nullif(entry->>'start_time','') is null or nullif(entry->>'end_time','') is null or (entry->>'start_time')::time >= (entry->>'end_time')::time)
    then raise exception 'Enter opening and closing times in order'; end if;
 end loop;
 return new;
end $$;
create trigger validate_hours before update of working_hours,timezone on public.businesses for each row execute function homeops_private.check_calendar();

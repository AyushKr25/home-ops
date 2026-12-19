-- The admin auth API can populate app metadata in a second statement.
create function homeops_private.finish_worker() returns trigger language plpgsql security definer set search_path='' as $$
declare
 info jsonb:=new.raw_app_meta_data->'homeops_worker';
 pid uuid; org uuid; wid uuid;
begin
 if info is null or old.raw_app_meta_data?'homeops_worker' then return new; end if;
 select profile_id,business_id into pid,org from public.business_members where user_id=new.id and role='customer';
 if pid is null or org is distinct from (info->>'business_id')::uuid then return new; end if;
 delete from public.customers where profile_id=pid;
 update public.profiles set role='worker',phone=info->>'phone' where id=pid;
 update public.business_members set role='worker' where profile_id=pid;
 insert into public.workers(business_id,profile_id,rating,status,skills,bio,is_active)
 values(org,pid,coalesce((info->>'rating')::numeric,0),info->>'status',
 array(select jsonb_array_elements_text(info->'skills')),info->>'bio',true) returning id into wid;
 insert into public.worker_working_hours(worker_id,day_of_week,start_time,end_time,is_working)
 select wid,d,'09:00'::time,case when d=6 then '14:00'::time else '18:00'::time end,d<>0 from generate_series(0,6) d;
 return new;
end $$;
revoke execute on function homeops_private.finish_worker from public,anon,authenticated;
create trigger enroll_worker after update of raw_app_meta_data on auth.users for each row execute function homeops_private.finish_worker();

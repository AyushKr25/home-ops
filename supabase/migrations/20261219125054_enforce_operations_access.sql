-- Existing businesses and bookings are retained. A single service provider accepts public signups.
create schema if not exists homeops_private;
revoke all on schema homeops_private from public;
grant usage on schema homeops_private to authenticated;

create function homeops_private.enroll() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  org uuid;
  pid uuid;
  wid uuid;
  worker jsonb := new.raw_app_meta_data->'homeops_worker';
  account_role text := case when worker is null then 'customer' else 'worker' end;
begin
  -- Only the Auth admin API can set app_metadata. Never trust role or tenant in user_metadata.
  if worker is null then
    select id into strict org from public.businesses where slug='homeops-demo';
  else
    select id into strict org from public.businesses where id=(worker->>'business_id')::uuid;
  end if;
  insert into public.profiles(user_id,business_id,full_name,email,phone,role)
    values(new.id,org,left(coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'),''),split_part(new.email,'@',1)),100),
      new.email,worker->>'phone',account_role) returning id into pid;
  insert into public.business_members(user_id,business_id,profile_id,role) values(new.id,org,pid,account_role);
  if worker is null then
    insert into public.customers(business_id,profile_id) values(org,pid);
  else
    insert into public.workers(business_id,profile_id,rating,status,skills,bio,is_active)
      values(org,pid,coalesce((worker->>'rating')::numeric,0),worker->>'status',
      array(select jsonb_array_elements_text(worker->'skills')),worker->>'bio',true) returning id into wid;
    insert into public.worker_working_hours(worker_id,day_of_week,start_time,end_time,is_working)
      select wid,d,'09:00'::time, case when d=6 then '14:00'::time else '18:00'::time end,d<>0 from generate_series(0,6) d;
  end if;
  return new;
end $$;
create trigger enroll_homeops after insert on auth.users for each row execute function homeops_private.enroll();

create function homeops_private.org() returns uuid stable language sql security definer set search_path='' as $$
 select m.business_id from public.business_members m
 where m.user_id=auth.uid() and (m.role<>'worker' or exists(
 select 1 from public.workers w where w.profile_id=m.profile_id and w.business_id=m.business_id and w.is_active))
 limit 1
$$;
create function homeops_private.admin() returns boolean stable language sql security definer set search_path='' as $$
 select exists(select from public.business_members where user_id=auth.uid() and business_id=homeops_private.org() and role='business_admin')
$$;
create function homeops_private.worker() returns uuid stable language sql security definer set search_path='' as $$
 select w.id from public.workers w join public.business_members m using(business_id,profile_id)
 where m.user_id=auth.uid() and m.role='worker' and w.is_active and m.business_id=homeops_private.org()
$$;
create function homeops_private.customer() returns uuid stable language sql security definer set search_path='' as $$
 select c.id from public.customers c join public.business_members m using(business_id,profile_id)
 where m.user_id=auth.uid() and m.role='customer' and m.business_id=homeops_private.org()
$$;
create function homeops_private.contact(pid uuid) returns boolean stable language sql security definer set search_path='' as $$
 select exists(select from public.bookings b join public.workers w on w.id=b.worker_id join public.customers c on c.id=b.customer_id
 where b.business_id=homeops_private.org() and b.status in ('assigned','in_progress','completed')
 and ((w.id=homeops_private.worker() and c.profile_id=pid) or (c.id=homeops_private.customer() and w.profile_id=pid)))
$$;

-- Replace broad business-wide policies with explicit access by module.
do $$
declare p record; t text;
begin
 for t in select unnest(array['ai_conversations','ai_insights','ai_messages','audit_logs','blocked_slots','bookings','business_members','businesses','customers','expense_categories','expense_group_members','expense_groups','expense_splits','expenses','inventory_categories','inventory_items','inventory_movements','inventory_usage','invoice_items','invoices','notifications','payments','product_categories','products','profiles','sale_items','sales','service_categories','service_materials','services','settlements','tasks','worker_working_hours','workers']) loop
   for p in select policyname from pg_policies where schemaname='public' and tablename=t loop
     execute format('drop policy %I on public.%I',p.policyname,t);
   end loop;
   execute format('alter table public.%I enable row level security',t);
   execute format('revoke all on public.%I from anon,authenticated,public',t);
   execute format('grant select on public.%I to authenticated',t);
   execute format('grant all on public.%I to service_role',t);
 end loop;
end $$;
create policy scope_select on public.businesses for select to authenticated using (id=(select homeops_private.org()));
grant update(name,address,phone,email,description,timezone,working_hours,updated_at) on public.businesses to authenticated;
create policy scope_update on public.businesses for update to authenticated using (id=(select homeops_private.org()) and (select homeops_private.admin())) with check (id=(select homeops_private.org()) and (select homeops_private.admin()));
create policy scope_select on public.business_members for select to authenticated using (business_id=(select homeops_private.org()) and ((select homeops_private.admin()) or user_id=(select auth.uid())));
create policy scope_select on public.profiles for select to authenticated using (business_id=(select homeops_private.org()) and ((select homeops_private.admin()) or user_id=(select auth.uid()) or homeops_private.contact(id)));
grant update(full_name,phone,avatar_url,updated_at) on public.profiles to authenticated;
create policy scope_update on public.profiles for update to authenticated using (business_id=(select homeops_private.org()) and ((select homeops_private.admin()) or user_id=(select auth.uid()))) with check (business_id=(select homeops_private.org()) and ((select homeops_private.admin()) or user_id=(select auth.uid())));
create policy scope_select on public.customers for select to authenticated using (business_id=(select homeops_private.org()) and ((select homeops_private.admin()) or id=(select homeops_private.customer()) or homeops_private.contact(profile_id)));
grant update(address,city,state,pincode,updated_at) on public.customers to authenticated;
create policy scope_update on public.customers for update to authenticated using (id=(select homeops_private.customer()) and business_id=(select homeops_private.org())) with check (id=(select homeops_private.customer()) and business_id=(select homeops_private.org()));
create policy scope_select on public.workers for select to authenticated using (business_id=(select homeops_private.org()) and ((select homeops_private.admin()) or id=(select homeops_private.worker()) or homeops_private.contact(profile_id)));
grant update(status,is_active,skills,bio,rating,updated_at) on public.workers to authenticated;
create policy scope_update on public.workers for update to authenticated using (business_id=(select homeops_private.org()) and (select homeops_private.admin())) with check (business_id=(select homeops_private.org()) and (select homeops_private.admin()));
create policy scope_select on public.blocked_slots for select to authenticated using (worker_id=(select homeops_private.worker()) or ((select homeops_private.admin()) and worker_id in (select id from public.workers)));
create policy scope_select on public.worker_working_hours for select to authenticated using (worker_id=(select homeops_private.worker()) or ((select homeops_private.admin()) and worker_id in (select id from public.workers)));
grant insert,update,delete on public.services to authenticated;
create policy scope_all on public.services for all to authenticated using (business_id=(select homeops_private.org()) and (select homeops_private.admin())) with check (business_id=(select homeops_private.org()) and (select homeops_private.admin()));
grant insert,update,delete on public.inventory_items to authenticated;
create policy scope_all on public.inventory_items for all to authenticated using (business_id=(select homeops_private.org()) and (select homeops_private.admin())) with check (business_id=(select homeops_private.org()) and (select homeops_private.admin()));
grant insert,update,delete on public.service_categories to authenticated;
create policy scope_all on public.service_categories for all to authenticated using (business_id=(select homeops_private.org()) and (select homeops_private.admin())) with check (business_id=(select homeops_private.org()) and (select homeops_private.admin()));
grant insert,update,delete on public.inventory_categories to authenticated;
create policy scope_all on public.inventory_categories for all to authenticated using (business_id=(select homeops_private.org()) and (select homeops_private.admin())) with check (business_id=(select homeops_private.org()) and (select homeops_private.admin()));
grant insert,update,delete on public.products to authenticated;
create policy scope_all on public.products for all to authenticated using (business_id=(select homeops_private.org()) and (select homeops_private.admin())) with check (business_id=(select homeops_private.org()) and (select homeops_private.admin()));
grant insert,update,delete on public.product_categories to authenticated;
create policy scope_all on public.product_categories for all to authenticated using (business_id=(select homeops_private.org()) and (select homeops_private.admin())) with check (business_id=(select homeops_private.org()) and (select homeops_private.admin()));
grant insert,update,delete on public.expense_categories to authenticated;
create policy scope_all on public.expense_categories for all to authenticated using (business_id=(select homeops_private.org()) and (select homeops_private.admin())) with check (business_id=(select homeops_private.org()) and (select homeops_private.admin()));
grant insert,update,delete on public.expense_groups to authenticated;
create policy scope_all on public.expense_groups for all to authenticated using (business_id=(select homeops_private.org()) and (select homeops_private.admin())) with check (business_id=(select homeops_private.org()) and (select homeops_private.admin()));
grant insert,update,delete on public.tasks to authenticated;
create policy scope_all on public.tasks for all to authenticated using (business_id=(select homeops_private.org()) and (select homeops_private.admin())) with check (business_id=(select homeops_private.org()) and (select homeops_private.admin()));
create policy scope_select on public.services for select to authenticated using (business_id=(select homeops_private.org()) and (is_active or id in (select service_id from public.bookings)));
create policy scope_select on public.service_categories for select to authenticated using (business_id=(select homeops_private.org()));
create policy scope_select on public.inventory_items for select to authenticated using (business_id=(select homeops_private.org()) and (select homeops_private.worker()) is not null);
create policy scope_select on public.inventory_categories for select to authenticated using (business_id=(select homeops_private.org()) and (select homeops_private.worker()) is not null);
create policy scope_select on public.bookings for select to authenticated using (business_id=(select homeops_private.org()) and ((select homeops_private.admin()) or worker_id=(select homeops_private.worker()) or customer_id=(select homeops_private.customer())));
create policy scope_select on public.invoices for select to authenticated using (business_id=(select homeops_private.org()) and ((select homeops_private.admin()) or customer_id=(select homeops_private.customer())));
create policy scope_select on public.invoice_items for select to authenticated using (invoice_id in (select id from public.invoices));
create policy scope_select on public.payments for select to authenticated using (business_id=(select homeops_private.org()) and invoice_id in (select id from public.invoices));
create policy scope_select on public.sales for select to authenticated using (business_id=(select homeops_private.org()) and (select homeops_private.admin()));
create policy scope_select on public.expenses for select to authenticated using (business_id=(select homeops_private.org()) and (select homeops_private.admin()));
create policy scope_select on public.settlements for select to authenticated using (business_id=(select homeops_private.org()) and (select homeops_private.admin()));
create policy scope_select on public.audit_logs for select to authenticated using (business_id=(select homeops_private.org()) and (select homeops_private.admin()));
create policy scope_select on public.inventory_usage for select to authenticated using (business_id=(select homeops_private.org()) and (select homeops_private.admin()));
create policy scope_select on public.inventory_movements for select to authenticated using (business_id=(select homeops_private.org()) and (select homeops_private.admin()));
create policy scope_select on public.ai_insights for select to authenticated using (business_id=(select homeops_private.org()) and (select homeops_private.admin()));
grant update(is_read) on public.ai_insights to authenticated;
create policy scope_update on public.ai_insights for update to authenticated using (business_id=(select homeops_private.org()) and (select homeops_private.admin())) with check (business_id=(select homeops_private.org()) and (select homeops_private.admin()));
grant insert on public.inventory_movements to authenticated;
create policy scope_all on public.inventory_movements for all to authenticated using (business_id=(select homeops_private.org()) and (select homeops_private.admin()) and created_by=(select auth.uid())) with check (business_id=(select homeops_private.org()) and (select homeops_private.admin()) and created_by=(select auth.uid()));
create policy scope_select on public.sale_items for select to authenticated using ((select homeops_private.admin()) and sale_id in (select id from public.sales));
create policy scope_select on public.expense_splits for select to authenticated using ((select homeops_private.admin()) and expense_id in (select id from public.expenses));
grant insert,update,delete on public.service_materials to authenticated;
create policy scope_all on public.service_materials for all to authenticated using ((select homeops_private.admin()) and service_id in (select id from public.services) and inventory_item_id in (select id from public.inventory_items)) with check ((select homeops_private.admin()) and service_id in (select id from public.services) and inventory_item_id in (select id from public.inventory_items));
grant insert,update,delete on public.expense_group_members to authenticated;
create policy scope_all on public.expense_group_members for all to authenticated using ((select homeops_private.admin()) and group_id in (select id from public.expense_groups) and exists(select from public.profiles p where p.id=profile_id and p.user_id=expense_group_members.user_id)) with check ((select homeops_private.admin()) and group_id in (select id from public.expense_groups) and exists(select from public.profiles p where p.id=profile_id and p.user_id=expense_group_members.user_id));
create policy scope_select on public.tasks for select to authenticated using (business_id=(select homeops_private.org()) and assignee_id=(select auth.uid()) and (select homeops_private.worker()) is not null);
create policy scope_update on public.tasks for update to authenticated using (business_id=(select homeops_private.org()) and assignee_id=(select auth.uid()) and (select homeops_private.worker()) is not null) with check (business_id=(select homeops_private.org()) and assignee_id=(select auth.uid()) and (select homeops_private.worker()) is not null);
create policy scope_select on public.notifications for select to authenticated using (business_id=(select homeops_private.org()) and user_id=(select auth.uid()));
create policy scope_select on public.ai_conversations for select to authenticated using (business_id=(select homeops_private.org()) and user_id=(select auth.uid()));
grant update(is_read) on public.notifications to authenticated;
create policy scope_update on public.notifications for update to authenticated using (business_id=(select homeops_private.org()) and user_id=(select auth.uid())) with check (business_id=(select homeops_private.org()) and user_id=(select auth.uid()));
grant delete on public.ai_conversations to authenticated;
create policy scope_delete on public.ai_conversations for delete to authenticated using (business_id=(select homeops_private.org()) and user_id=(select auth.uid()));
create policy scope_select on public.ai_messages for select to authenticated using (conversation_id in (select id from public.ai_conversations));

create function homeops_private.task_fields() returns trigger language plpgsql set search_path='' as $$
begin
 if current_user='authenticated' and not homeops_private.admin() and
 (to_jsonb(new)-array['status','updated_at','completed_at']) is distinct from (to_jsonb(old)-array['status','updated_at','completed_at'])
 then raise exception 'Only task progress may be changed'; end if;
 new.completed_at=case when new.status='completed' then coalesce(old.completed_at,now()) end;
 new.updated_at=now();
 return new;
end $$;
create trigger task_progress before update on public.tasks for each row execute function homeops_private.task_fields();

revoke execute on all functions in schema homeops_private from public,anon;
grant execute on all functions in schema homeops_private to authenticated;

-- Slot times are local to the provider. Reserve a technician under lock while pending.
create or replace function public.get_available_slots(p_service_id uuid,p_booking_date date,p_worker_id uuid default null)
returns table(start_time time,end_time time,worker_id uuid,worker_name text)
language sql stable set search_path=public,pg_temp as $$
 with hours as (
 select b.id,b.timezone,s.duration_minutes*interval '1 minute' duration,
 b.working_hours->lower(to_char(p_booking_date,'FMDay')) h
 from businesses b join services s on s.business_id=b.id
 where s.id=p_service_id and s.is_active and s.duration_minutes between 1 and 1440
 ), candidates as (
 select a.*,w.id wid,w.profile_id,d as begin_at,d+a.duration finish_at
 from hours a join workers w on w.business_id=a.id and w.is_active and w.status='available'
 join worker_working_hours wh on wh.worker_id=w.id and wh.day_of_week=extract(dow from p_booking_date) and wh.is_working
 cross join lateral generate_series(p_booking_date+greatest((h->>'start_time')::time,wh.start_time),
 p_booking_date+least((h->>'end_time')::time,wh.end_time)-a.duration, interval '30 min') d
 where (h->>'is_working')::boolean and (p_worker_id is null or w.id=p_worker_id)
 )
 select begin_at::time,finish_at::time,c.wid,p.full_name from candidates c join profiles p on p.id=c.profile_id
 where begin_at>now() at time zone c.timezone
 and not coalesce(begin_at::time<nullif(h->>'break_end','')::time and finish_at::time>nullif(h->>'break_start','')::time,false)
 and not exists(select from bookings b where b.worker_id=c.wid and b.booking_date=p_booking_date and b.status in ('pending','assigned','in_progress')
 and b.start_time<finish_at::time and b.end_time>begin_at::time)
 and not exists(select from blocked_slots bl where bl.worker_id=c.wid and bl.start_time<finish_at at time zone c.timezone and bl.end_time>begin_at at time zone c.timezone)
 order by begin_at,c.wid
$$;

create function public.request_visit(actor uuid,service uuid,day_requested date,slot time,location_text text,details text)
returns uuid language plpgsql set search_path=public,pg_temp as $$
declare org uuid; cid uuid; result uuid; available record;
begin
 select m.business_id,c.id into strict org,cid from business_members m join customers c using(business_id,profile_id)
 where m.user_id=actor and m.role='customer';
 perform 1 from businesses where id=org for update;
 if length(trim(location_text))<3 or location_text is null then raise exception 'Enter the service address'; end if;
 select * into available from get_available_slots(service,day_requested,null) where start_time=slot limit 1;
 if not found then raise exception 'This time is no longer available'; end if;
 if exists(select from bookings where customer_id=cid and booking_date=day_requested and status in ('pending','assigned','in_progress')
 and start_time<available.end_time and end_time>slot) then raise exception 'You already have a booking at this time'; end if;
 insert into bookings(business_id,customer_id,service_id,worker_id,booking_date,start_time,end_time,status,address,notes,total_amount)
 select org,cid,service,available.worker_id,day_requested,slot,available.end_time,'pending',trim(location_text),details,price
 from services where id=service and business_id=org and is_active returning id into strict result;
 insert into notifications(business_id,user_id,type,title,message,reference_type,reference_id)
 select org,user_id,'new_booking','Booking request',day_requested||' at '||slot,'booking',result
 from business_members where business_id=org and role='business_admin';
 return result;
end $$;

create function public.adjust_stock(item uuid,kind text,delta numeric) returns void language plpgsql
set search_path=public,pg_temp as $$
declare org uuid:=homeops_private.org(); cost numeric;
begin
 if not homeops_private.admin() or delta is null or delta=0 then raise exception 'Invalid stock adjustment'; end if;
 if kind='products' then
 update products set current_stock=current_stock+delta,updated_at=now() where id=item and business_id=org returning purchase_cost into strict cost;
 elsif kind='inventory_items' then
 update inventory_items set current_stock=current_stock+delta,updated_at=now() where id=item and business_id=org returning purchase_cost into strict cost;
 else raise exception 'Invalid item type'; end if;
 insert into inventory_movements(business_id,inventory_item_id,product_id,type,quantity,unit_cost,total_cost,reference_type,created_by)
 values(org,case when kind='inventory_items' then item end,case when kind='products' then item end,'adjustment',delta,cost,abs(delta*cost),'manual_adjustment',auth.uid());
end $$;
revoke execute on function public.adjust_stock from public,anon;
grant execute on function public.adjust_stock to authenticated;

alter table products add constraint products_positive_stock check(current_stock>=0 and selling_price>=0 and purchase_cost>=0) not valid;
alter table inventory_items add constraint items_positive_stock check(current_stock>=0 and purchase_cost>=0) not valid;
create table homeops_private.ai_requests(actor uuid, requested_at timestamptz default now());
create index ai_budget on homeops_private.ai_requests(actor,requested_at);
create function public.claim_ai_request(actor_id uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtext(actor_id::text));
 delete from homeops_private.ai_requests where requested_at<now()-interval '1 day';
 if (select count(*) from homeops_private.ai_requests where actor=actor_id)>=40
 or (select count(*) from homeops_private.ai_requests where actor=actor_id and requested_at>now()-interval '1 minute')>=6 then return false; end if;
 insert into homeops_private.ai_requests(actor) values(actor_id);
 return true;
end $$;

create or replace function public.assign_worker_to_booking(p_booking_id uuid, p_worker_id uuid, p_user_id uuid) returns void language plpgsql set search_path=public,pg_temp as $$
DECLARE
    v_booking bookings%ROWTYPE;
    v_worker workers%ROWTYPE;
    v_business_id UUID;
BEGIN
    SELECT * INTO v_booking FROM bookings WHERE id = p_booking_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Booking not found'; END IF;

    SELECT * INTO v_worker FROM workers WHERE id = p_worker_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Worker not found'; END IF;

    v_business_id := v_booking.business_id;

    IF v_worker.business_id != v_business_id THEN
        RAISE EXCEPTION 'Worker does not belong to this business';
    END IF;

    IF v_booking.status NOT IN ('pending','assigned') OR NOT v_worker.is_active THEN RAISE EXCEPTION 'Assignment unavailable'; END IF;
    IF v_booking.worker_id IS DISTINCT FROM p_worker_id AND NOT EXISTS(
      SELECT FROM get_available_slots(v_booking.service_id,v_booking.booking_date,p_worker_id) WHERE start_time=v_booking.start_time
    ) THEN RAISE EXCEPTION 'Worker is unavailable at this time'; END IF;
    IF v_worker.status != 'available' THEN
        RAISE EXCEPTION 'Worker is not available';
    END IF;

    IF EXISTS (
        SELECT 1 FROM bookings
        WHERE id <> p_booking_id AND worker_id = p_worker_id
        AND booking_date = v_booking.booking_date
        AND status IN ('pending', 'assigned', 'in_progress')
        AND start_time < v_booking.end_time
        AND end_time > v_booking.start_time
    ) THEN
        RAISE EXCEPTION 'Worker has conflicting booking';
    END IF;

    UPDATE bookings
    SET worker_id = p_worker_id, status = 'assigned', updated_at = NOW()
    WHERE id = p_booking_id;



    INSERT INTO audit_logs (business_id, actor_id, action, entity, entity_id, metadata)
    VALUES (v_business_id, p_user_id, 'WORKER_ASSIGNED', 'booking', p_booking_id, jsonb_build_object('worker_id', p_worker_id));

    INSERT INTO notifications (business_id, user_id, type, title, message, reference_type, reference_id)
    SELECT v_business_id, pr.user_id, 'booking_assigned', 'New Job Assigned', 'You have been assigned to a new job', 'booking', p_booking_id
    FROM workers w JOIN profiles pr ON pr.id = w.profile_id
    WHERE w.id = p_worker_id;
END;
$$;

create or replace function public.complete_booking_transaction(p_booking_id uuid, p_user_id uuid, p_inventory_deductions jsonb, p_service_price numeric, p_customer_id uuid) returns void language plpgsql set search_path=public,pg_temp as $$
DECLARE
    v_business_id UUID;
    v_service_id UUID;
    v_booking_record bookings%ROWTYPE;
    v_invoice_id UUID;
    v_invoice_number TEXT;
    v_deduction JSONB;
    v_item_id UUID;
    v_quantity NUMERIC;
    v_unit_cost NUMERIC;
    v_total_cost NUMERIC;
BEGIN
    -- Get booking details
    SELECT * INTO v_booking_record
    FROM bookings
    WHERE id = p_booking_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Booking not found';
    END IF;

    IF v_booking_record.status <> 'in_progress' OR NOT EXISTS (
      SELECT FROM workers w JOIN profiles p ON w.profile_id=p.id
      WHERE w.id=v_booking_record.worker_id AND w.is_active AND p.user_id=p_user_id
    ) THEN RAISE EXCEPTION 'Only the assigned worker can complete an active job'; END IF;
    p_customer_id := v_booking_record.customer_id;
    p_service_price := v_booking_record.total_amount;
    SELECT coalesce(jsonb_agg(jsonb_build_object('item_id',i.id,'quantity',sm.quantity,'unit_cost',i.purchase_cost)), '[]')
    INTO p_inventory_deductions FROM service_materials sm JOIN inventory_items i ON i.id=sm.inventory_item_id
    WHERE sm.service_id=v_booking_record.service_id AND i.business_id=v_booking_record.business_id;
    v_business_id := v_booking_record.business_id;
    v_service_id := v_booking_record.service_id;

    -- Update booking status to completed
    UPDATE bookings
    SET status = 'completed', updated_at = NOW()
    WHERE id = p_booking_id;

    -- Process inventory deductions
    FOR v_deduction IN SELECT * FROM jsonb_array_elements(p_inventory_deductions)
    LOOP
        v_item_id := (v_deduction->>'item_id')::UUID;
        v_quantity := (v_deduction->>'quantity')::NUMERIC;
        v_unit_cost := (v_deduction->>'unit_cost')::NUMERIC;
        v_total_cost := v_quantity * v_unit_cost;

        -- Deduct inventory
        UPDATE inventory_items
        SET current_stock = current_stock - v_quantity,
            updated_at = NOW()
        WHERE id = v_item_id;

        -- Record inventory usage
        INSERT INTO inventory_usage (
            business_id,
            booking_id,
            inventory_item_id,
            quantity_used,
            unit_cost,
            total_cost
        ) VALUES (
            v_business_id,
            p_booking_id,
            v_item_id,
            v_quantity,
            v_unit_cost,
            v_total_cost
        );

        -- Record inventory movement
        INSERT INTO inventory_movements (
            business_id,
            inventory_item_id,
            type,
            quantity,
            unit_cost,
            total_cost,
            reference_type,
            reference_id,
            notes,
            created_by
        ) VALUES (
            v_business_id,
            v_item_id,
            'service_usage',
            -v_quantity,
            v_unit_cost,
            v_total_cost,
            'booking',
            p_booking_id,
            'Service completion: inventory consumed',
            p_user_id
        );
    END LOOP;

    -- Check if invoice already exists (idempotency)
    SELECT id INTO v_invoice_id
    FROM invoices
    WHERE booking_id = p_booking_id
    LIMIT 1;

    IF v_invoice_id IS NULL THEN
        -- Generate invoice number
        v_invoice_number := 'INV-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || upper(left(gen_random_uuid()::text,8));

        -- Create invoice
        INSERT INTO invoices (
            business_id,
            customer_id,
            booking_id,
            invoice_number,
            invoice_date,
            due_date,
            subtotal,
            discount,
            tax,
            total,
            paid_amount,
            remaining_amount,
            status,
            notes
        ) VALUES (
            v_business_id,
            p_customer_id,
            p_booking_id,
            v_invoice_number,
            CURRENT_DATE,
            CURRENT_DATE + INTERVAL '7 days',
            p_service_price,
            0,
            0,
            p_service_price,
            0,
            p_service_price,
            'pending',
            'Auto-generated from booking completion'
        ) RETURNING id INTO v_invoice_id;

        -- Create invoice item for service
        INSERT INTO invoice_items (
            invoice_id,
            description,
            quantity,
            unit_price,
            discount,
            tax,
            total,
            reference_type,
            reference_id
        ) VALUES (
            v_invoice_id,
            (SELECT name FROM services WHERE id = v_service_id),
            1,
            p_service_price,
            0,
            0,
            p_service_price,
            'service',
            v_service_id
        );
    END IF;

    -- Create audit log
    INSERT INTO audit_logs (
        business_id,
        actor_id,
        action,
        entity,
        entity_id,
        metadata
    ) VALUES (
        v_business_id,
        p_user_id,
        'BOOKING_COMPLETED',
        'booking',
        p_booking_id,
        jsonb_build_object(
            'service_id', v_service_id,
            'inventory_deductions', p_inventory_deductions,
            'invoice_id', v_invoice_id
        )
    );

    -- Create notifications for customer
    INSERT INTO notifications (
        business_id,
        user_id,
        type,
        title,
        message,
        reference_type,
        reference_id
    )
    SELECT
        v_business_id,
        p.user_id,
        'booking_completed',
        'Service Completed',
        'Your service has been completed. Invoice generated.',
        'booking',
        p_booking_id
    FROM customers c JOIN profiles p ON p.id = c.profile_id
    WHERE c.id = p_customer_id;

    -- Create notification for admin
    INSERT INTO notifications (
        business_id,
        user_id,
        type,
        title,
        message,
        reference_type,
        reference_id
    )
    SELECT
        v_business_id,
        bm.user_id,
        'booking_completed',
        'Booking Completed',
        'A booking has been completed and invoice generated.',
        'booking',
        p_booking_id
    FROM business_members bm
    WHERE bm.business_id = v_business_id
    AND bm.role = 'business_admin';

EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Transaction failed: %', SQLERRM;
END;
$$;

create or replace function public.create_sale_transaction(p_business_id uuid, p_customer_id uuid, p_sale_items jsonb, p_payment_method text, p_payment_reference text, p_notes text, p_user_id uuid) returns uuid language plpgsql set search_path=public,pg_temp as $$
DECLARE
    v_sale_id UUID;
    v_item JSONB;
    v_product_id UUID;
    v_quantity NUMERIC;
    v_unit_price NUMERIC;
    v_discount NUMERIC;
    v_total NUMERIC;
    v_subtotal NUMERIC := 0;
    v_total_discount NUMERIC := 0;
    v_product products%ROWTYPE;
BEGIN
    -- Validate all items have stock
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_sale_items)
    LOOP
        v_product_id := (v_item->>'product_id')::UUID;
        v_quantity := (v_item->>'quantity')::NUMERIC;

        SELECT * INTO v_product FROM products WHERE id = v_product_id AND business_id=p_business_id AND is_active FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Product not found: %', v_product_id; END IF;
        IF v_quantity<=0 OR (v_item->>'unit_price')::numeric<0 OR coalesce((v_item->>'discount')::numeric,0) NOT BETWEEN 0 AND v_quantity*(v_item->>'unit_price')::numeric
        THEN RAISE EXCEPTION 'Check quantity and price'; END IF;
        IF v_product.current_stock < v_quantity THEN
            RAISE EXCEPTION 'Insufficient stock for product %: need %, have %', v_product.name, v_quantity, v_product.current_stock;
        END IF;
    END LOOP;

    -- Calculate totals
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_sale_items)
    LOOP
        v_unit_price := (v_item->>'unit_price')::NUMERIC;
        v_discount := COALESCE((v_item->>'discount')::NUMERIC, 0);
        v_quantity := (v_item->>'quantity')::NUMERIC;
        v_total := (v_unit_price * v_quantity) - v_discount;
        v_subtotal := v_subtotal + (v_unit_price * v_quantity);
        v_total_discount := v_total_discount + v_discount;
    END LOOP;

    -- Create sale
    INSERT INTO sales (
        business_id,
        customer_id,
        sale_date,
        subtotal,
        discount,
        tax,
        total,
        payment_method,
        payment_reference,
        notes,
        created_by
    ) VALUES (
        p_business_id,
        p_customer_id,
        NOW(),
        v_subtotal,
        v_total_discount,
        0,
        v_subtotal - v_total_discount,
        p_payment_method,
        p_payment_reference,
        p_notes,
        p_user_id
    ) RETURNING id INTO v_sale_id;

    -- Create sale items and deduct inventory
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_sale_items)
    LOOP
        v_product_id := (v_item->>'product_id')::UUID;
        v_quantity := (v_item->>'quantity')::NUMERIC;
        v_unit_price := (v_item->>'unit_price')::NUMERIC;
        v_discount := COALESCE((v_item->>'discount')::NUMERIC, 0);
        v_total := (v_unit_price * v_quantity) - v_discount;

        INSERT INTO sale_items (sale_id, product_id, quantity, unit_price, discount, total)
        VALUES (v_sale_id, v_product_id, v_quantity, v_unit_price, v_discount, v_total);

        -- Deduct product stock
        UPDATE products SET current_stock = current_stock - v_quantity, updated_at = NOW() WHERE id = v_product_id;

        -- Record inventory movement
        INSERT INTO inventory_movements (
            business_id,
            product_id,
            type,
            quantity,
            unit_cost,
            total_cost,
            reference_type,
            reference_id,
            notes,
            created_by
        ) VALUES (
            p_business_id,
            v_product_id,
            'sale',
            -v_quantity,
            v_unit_price,
            v_unit_price * v_quantity,
            'sale',
            v_sale_id,
            'Product sale',
            p_user_id
        );
    END LOOP;

    RETURN v_sale_id;
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Sale creation failed: %', SQLERRM;
END;
$$;

create or replace function public.record_payment_transaction(p_invoice_id uuid, p_amount numeric, p_payment_method text, p_payment_reference text, p_notes text, p_user_id uuid) returns void language plpgsql set search_path=public,pg_temp as $$
DECLARE
    v_invoice invoices%ROWTYPE;
    v_new_paid NUMERIC;
    v_new_remaining NUMERIC;
    v_new_status TEXT;
BEGIN
    SELECT * INTO v_invoice FROM invoices WHERE id = p_invoice_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found'; END IF;

    IF p_amount IS NULL OR p_amount<=0 OR p_amount>v_invoice.remaining_amount THEN RAISE EXCEPTION 'Check the outstanding balance'; END IF;
    v_new_paid := v_invoice.paid_amount + p_amount;
    v_new_remaining := v_invoice.total - v_new_paid;

    IF v_new_paid >= v_invoice.total THEN
        v_new_status := 'paid';
        v_new_remaining := 0;
    ELSIF v_new_paid > 0 THEN
        v_new_status := 'partial';
    ELSE
        v_new_status := v_invoice.status;
    END IF;

    -- Check for overdue
    IF v_invoice.due_date < CURRENT_DATE AND v_new_remaining > 0 THEN
        v_new_status := 'overdue';
    END IF;

    INSERT INTO payments (
        business_id,
        invoice_id,
        amount,
        payment_method,
        payment_date,
        payment_reference,
        notes,
        created_by
    ) VALUES (
        v_invoice.business_id,
        p_invoice_id,
        p_amount,
        p_payment_method,
        NOW(),
        p_payment_reference,
        p_notes,
        p_user_id
    );

    UPDATE invoices
    SET paid_amount = v_new_paid,
        remaining_amount = v_new_remaining,
        status = v_new_status,
        updated_at = NOW()
    WHERE id = p_invoice_id;

    INSERT INTO audit_logs (business_id, actor_id, action, entity, entity_id, metadata)
    VALUES (v_invoice.business_id, p_user_id, 'PAYMENT_RECORDED', 'invoice', p_invoice_id, jsonb_build_object('amount', p_amount, 'method', p_payment_method));
END;
$$;

create or replace function public.settle_wallet_transaction(p_group_id uuid, p_from_user_id uuid, p_to_user_id uuid, p_amount numeric, p_payment_method text, p_reference text, p_notes text, p_user_id uuid) returns void language plpgsql set search_path=public,pg_temp as $$
DECLARE
    v_business_id UUID;
BEGIN
    SELECT business_id INTO v_business_id FROM expense_groups WHERE id = p_group_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Group not found'; END IF;

    -- Verify both users are members
    IF NOT EXISTS (SELECT 1 FROM expense_group_members WHERE group_id = p_group_id AND user_id = p_from_user_id) THEN
        RAISE EXCEPTION 'From user is not a member of this group';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM expense_group_members WHERE group_id = p_group_id AND user_id = p_to_user_id) THEN
        RAISE EXCEPTION 'To user is not a member of this group';
    END IF;

    -- Record settlement
    IF p_from_user_id=p_to_user_id OR p_amount<=0 OR EXISTS(
      WITH ledger AS (
        SELECT payer_id u,amount x FROM expenses WHERE group_id=p_group_id
        UNION ALL SELECT s.user_id,-s.amount FROM expense_splits s JOIN expenses e ON e.id=s.expense_id WHERE e.group_id=p_group_id
        UNION ALL SELECT from_user_id,amount FROM settlements WHERE group_id=p_group_id
        UNION ALL SELECT to_user_id,-amount FROM settlements WHERE group_id=p_group_id
      ) SELECT FROM (values(p_to_user_id,1),(p_from_user_id,-1)) as m(person,sgn)
        WHERE sgn * coalesce((select sum(x) from ledger where u=person),0)<p_amount
    ) THEN RAISE EXCEPTION 'Transfer exceeds the outstanding balance'; END IF;
    INSERT INTO settlements (
        business_id,
        group_id,
        from_user_id,
        to_user_id,
        amount,
        settlement_date,
        payment_method,
        reference,
        notes,
        created_by
    ) VALUES (
        v_business_id,
        p_group_id,
        p_from_user_id,
        p_to_user_id,
        p_amount,
        NOW(),
        p_payment_method,
        p_reference,
        p_notes,
        p_user_id
    );

    -- Update expense splits
    -- Balances count the transfer once, including partial reimbursements.
    INSERT INTO audit_logs (business_id, actor_id, action, entity, entity_id, metadata)
    VALUES (v_business_id, p_user_id, 'WALLET_SETTLED', 'settlement', p_group_id, jsonb_build_object('from_user', p_from_user_id, 'to_user', p_to_user_id, 'amount', p_amount));
END;
$$;

create or replace function public.create_expense_transaction(p_business_id uuid, p_group_id uuid, p_category_id uuid, p_payer_id uuid, p_amount numeric, p_description text, p_expense_date date, p_split_type text, p_splits jsonb, p_inventory_item_id uuid, p_user_id uuid) returns uuid language plpgsql set search_path=public,pg_temp as $$
DECLARE
    v_expense_id UUID;
    v_split JSONB;
    v_user_id UUID;
    v_amount NUMERIC;
    v_percentage NUMERIC;
    v_total_split NUMERIC := 0;
    v_split_count INT;
BEGIN
    -- Validate splits total equals expense amount
    v_split_count := jsonb_array_length(p_splits);

    FOR v_split IN SELECT * FROM jsonb_array_elements(p_splits)
    LOOP
        v_amount := (v_split->>'amount')::NUMERIC;
        v_total_split := v_total_split + v_amount;
    END LOOP;

    IF ROUND(v_total_split, 2) != ROUND(p_amount, 2) THEN
        RAISE EXCEPTION 'Split amounts total (%) does not equal expense amount (%)', v_total_split, p_amount;
    END IF;

    IF p_split_type = 'percentage' THEN
        DECLARE v_total_pct NUMERIC := 0;
        BEGIN
            FOR v_split IN SELECT * FROM jsonb_array_elements(p_splits)
            LOOP
                v_percentage := (v_split->>'percentage')::NUMERIC;
                v_total_pct := v_total_pct + v_percentage;
            END LOOP;
            IF ROUND(v_total_pct, 2) != 100 THEN
                RAISE EXCEPTION 'Percentage splits must total 100%%, got %', v_total_pct;
            END IF;
        END;
    END IF;

    -- Create expense
    INSERT INTO expenses (
        business_id,
        group_id,
        category_id,
        payer_id,
        amount,
        description,
        expense_date,
        split_type,
        inventory_item_id,
        created_by
    ) VALUES (
        p_business_id,
        p_group_id,
        p_category_id,
        p_payer_id,
        p_amount,
        p_description,
        p_expense_date,
        p_split_type,
        p_inventory_item_id,
        p_user_id
    ) RETURNING id INTO v_expense_id;

    -- Create splits
    FOR v_split IN SELECT * FROM jsonb_array_elements(p_splits)
    LOOP
        v_user_id := (v_split->>'user_id')::UUID;
        v_amount := (v_split->>'amount')::NUMERIC;
        v_percentage := CASE WHEN p_split_type = 'percentage' THEN (v_split->>'percentage')::NUMERIC ELSE NULL END;

        INSERT INTO expense_splits (expense_id, user_id, profile_id, amount, percentage)
        SELECT v_expense_id, v_user_id, p.id, v_amount, v_percentage
        FROM profiles p WHERE p.user_id = v_user_id;
    END LOOP;

    -- If inventory item provided, increase stock and record movement
    IF p_inventory_item_id IS NOT NULL THEN
        -- This would be handled by a separate inventory purchase flow
        NULL;
    END IF;

    RETURN v_expense_id;
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Expense creation failed: %', SQLERRM;
END;
$$;

-- The service performs authentication and authorization before invoking privileged transactions.
do $$
declare f regprocedure;
begin
 for f in select oid::regprocedure from pg_proc where pronamespace='public'::regnamespace
 and proname=any(array['get_current_business_id','is_business_admin','is_worker','get_current_profile_id','get_current_worker_id','get_current_customer_id','get_available_slots','start_job','assign_worker_to_booking','complete_booking_transaction','create_sale_transaction','record_payment_transaction','settle_wallet_transaction','is_group_member','create_expense_transaction','request_visit','claim_ai_request']) loop
   execute format('alter function %s set search_path=public,pg_temp', f);
   execute format('revoke execute on function %s from public,anon,authenticated', f);
   execute format('grant execute on function %s to service_role', f);
 end loop;
end $$;

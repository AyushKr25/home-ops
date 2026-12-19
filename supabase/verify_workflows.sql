-- Run only on a test workspace as database owner. Temporary writes roll back.
begin;
do $$
declare
 org uuid; manager uuid; tech uuid; shopper uuid; wid uuid; sku uuid; svc uuid;
 visit uuid; bill uuid; wallet uuid; cat uuid; ticket uuid; rate numeric;
 day_of_visit date := date_trunc('week',current_date)::date+14;
 slot_time time;
begin
 select business_id,user_id into strict org,manager from business_members where role='business_admin' limit 1;
 select user_id into strict shopper from business_members where role='customer' and business_id=org limit 1;
 select w.id,p.user_id into strict wid,tech from workers w join profiles p on p.id=w.profile_id where w.is_active and w.business_id=org limit 1;
 select id into strict svc from services where is_active and business_id=org order by duration_minutes limit 1;
 select start_time into strict slot_time from get_available_slots(svc,day_of_visit,wid) limit 1;
 visit := request_visit(shopper,svc,day_of_visit,slot_time,'HomeOps test address','Rollback test');
 begin
   perform request_visit(shopper,svc,day_of_visit,slot_time,'Duplicate','Rollback test');
   raise exception 'duplicate accepted' using errcode='XX000';
 exception when sqlstate 'P0001' then null; end;
 perform assign_worker_to_booking(visit,wid,manager);
 perform start_job(visit,tech);
 perform complete_booking_transaction(visit,tech,'[]',0,null);
 select id,total into strict bill,rate from invoices where booking_id=visit and customer_id is not null;
 perform record_payment_transaction(bill,round(rate/2,2),'cash',null,'test',manager);
 if (select status from invoices where id=bill)<>'partial' then raise exception 'Missing partial payment'; end if;
 perform record_payment_transaction(bill,rate-round(rate/2,2),'upi',null,'test',manager);
 if (select status from invoices where id=bill)<>'paid' then raise exception 'Missing full payment'; end if;
 select id into strict sku from products where is_active and current_stock>0 and business_id=org limit 1;
 ticket := create_sale_transaction(org,null,jsonb_build_array(jsonb_build_object('product_id',sku,'quantity',1,'unit_price',10)),'cash',null,'Rollback test',manager);
 if (select count(*) from sale_items where sale_id=ticket)<>1 then raise exception 'Missing sale'; end if;
 insert into expense_groups(business_id,name,created_by) values(org,'Rollback test',manager) returning id into wallet;
 insert into expense_group_members(group_id,user_id,profile_id) select wallet,user_id,id from profiles where user_id in (manager,tech);
 select id into strict cat from expense_categories where business_id=org limit 1;
 perform create_expense_transaction(org,wallet,cat,manager,100,'Test',current_date,'equal',jsonb_build_array(jsonb_build_object('user_id',manager,'amount',50),jsonb_build_object('user_id',tech,'amount',50)),null,manager);
 perform settle_wallet_transaction(wallet,tech,manager,50,'cash',null,'Test',manager);
 insert into tasks(business_id,title,assignee_id,created_by,status,priority) values(org,'Rollback test',tech,manager,'todo','medium');
 perform set_config('request.jwt.claim.sub',shopper::text,true);
end $$;
set local role authenticated;
do $$
begin
 if (select count(*) from invoices)=0 or exists(select from tasks) or exists(select from payments where invoice_id not in (select id from invoices)) or exists(select from expenses)
 then raise exception 'Incorrect customer access'; end if;
 if has_function_privilege('authenticated','public.start_job(uuid,uuid)','execute') then raise exception 'Direct execution permitted'; end if;
end $$;
reset role;
select set_config('request.jwt.claim.sub',(select assignee_id::text from tasks where title='Rollback test' limit 1),true);
set local role authenticated;
do $$
begin
 if exists(select from invoices) or exists(select from payments) then raise exception 'Incorrect worker visibility'; end if;
 update tasks set status='completed' where title='Rollback test';
 if not found then raise exception 'Worker cannot change task progress'; end if;
end $$;
reset role;
select (select count(*) from bookings) as visits,(select count(*) from invoices where status='paid') as paid,(select count(*) from settlements) as transfers,(select count(*) from sales) as sales,(select count(*) from tasks where status='completed') as completed_tasks;
rollback;

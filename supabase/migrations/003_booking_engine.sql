-- 003_booking_engine.sql
-- Database functions for booking operations

-- Function to complete booking with inventory deduction and invoice generation
CREATE OR REPLACE FUNCTION complete_booking_transaction(
    p_booking_id UUID,
    p_user_id UUID,
    p_inventory_deductions JSONB,
    p_service_price NUMERIC,
    p_customer_id UUID
) RETURNS VOID AS $$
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
        v_invoice_number := 'INV-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || LPAD(FLOOR(RANDOM() * 10000)::TEXT, 4, '0');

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
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to generate available slots for a service on a given date
CREATE OR REPLACE FUNCTION get_available_slots(
    p_service_id UUID,
    p_booking_date DATE,
    p_worker_id UUID DEFAULT NULL
) RETURNS TABLE (
    start_time TIME,
    end_time TIME,
    worker_id UUID,
    worker_name TEXT
) AS $$
DECLARE
    v_service services%ROWTYPE;
    v_business_id UUID;
    v_working_hours JSONB;
    v_day_schedule JSONB;
    v_day_name TEXT;
    v_start_time TIME;
    v_end_time TIME;
    v_slot_interval INTERVAL := '30 minutes';
    v_duration INTERVAL;
    v_current_slot TIME;
    v_slot_end TIME;
    v_worker_ids UUID[];
    v_worker_record RECORD;
BEGIN
    -- Get service details
    SELECT * INTO v_service
    FROM services
    WHERE id = p_service_id;

    IF NOT FOUND THEN
        RETURN;
    END IF;

    v_business_id := v_service.business_id;
    v_duration := (v_service.duration_minutes || ' minutes')::INTERVAL;

    -- Get business working hours
    SELECT working_hours INTO v_working_hours
    FROM businesses
    WHERE id = v_business_id;

    v_day_name := CASE EXTRACT(DOW FROM p_booking_date)
        WHEN 0 THEN 'sunday'
        WHEN 1 THEN 'monday'
        WHEN 2 THEN 'tuesday'
        WHEN 3 THEN 'wednesday'
        WHEN 4 THEN 'thursday'
        WHEN 5 THEN 'friday'
        WHEN 6 THEN 'saturday'
    END;

    v_day_schedule := v_working_hours->>v_day_name;
    IF v_day_schedule IS NULL OR NOT (v_day_schedule->>'is_working')::BOOLEAN THEN
        RETURN;
    END IF;

    v_start_time := (v_day_schedule->>'start_time')::TIME;
    v_end_time := (v_day_schedule->>'end_time')::TIME;

    -- Get available workers
    IF p_worker_id IS NOT NULL THEN
        v_worker_ids := ARRAY[p_worker_id];
    ELSE
        SELECT ARRAY_AGG(w.id) INTO v_worker_ids
        FROM workers w
        WHERE w.business_id = v_business_id
        AND w.is_active = TRUE
        AND w.status = 'available';
    END IF;

    -- For each worker, generate slots
    FOREACH v_worker_record IN ARRAY v_worker_ids
    LOOP
        -- Check worker working hours for this day
        DECLARE
            v_worker_schedule RECORD;
            v_worker_start TIME;
            v_worker_end TIME;
            v_worker_is_working BOOLEAN;
            v_blocked_slots RECORD;
            v_has_conflict BOOLEAN;
            v_existing_booking RECORD;
        BEGIN
            SELECT start_time, end_time, is_working INTO v_worker_start, v_worker_end, v_worker_is_working
            FROM worker_working_hours
            WHERE worker_id = v_worker_record
            AND day_of_week = EXTRACT(DOW FROM p_booking_date)::INT;

            IF NOT FOUND OR NOT v_worker_is_working THEN
                CONTINUE;
            END IF;

            -- Use the more restrictive hours (business vs worker)
            v_current_slot := GREATEST(v_start_time, v_worker_start);
            v_slot_end := v_current_slot + v_duration;

            WHILE v_slot_end <= LEAST(v_end_time, v_worker_end) LOOP
                -- Check blocked slots
                SELECT 1 INTO v_has_conflict
                FROM blocked_slots bs
                WHERE bs.worker_id = v_worker_record
                AND bs.start_time <= (p_booking_date + v_slot_end)::TIMESTAMPTZ
                AND bs.end_time >= (p_booking_date + v_current_slot)::TIMESTAMPTZ
                LIMIT 1;

                IF v_has_conflict THEN
                    v_current_slot := v_current_slot + v_slot_interval;
                    v_slot_end := v_current_slot + v_duration;
                    CONTINUE;
                END IF;

                -- Check existing bookings
                SELECT 1 INTO v_has_conflict
                FROM bookings b
                WHERE b.worker_id = v_worker_record
                AND b.booking_date = p_booking_date
                AND b.status IN ('pending', 'assigned', 'in_progress')
                AND b.start_time < v_slot_end
                AND b.end_time > v_current_slot
                LIMIT 1;

                IF NOT v_has_conflict THEN
                    -- Get worker name
                    DECLARE
                        v_worker_name TEXT;
                    BEGIN
                        SELECT p.full_name INTO v_worker_name
                        FROM workers w
                        JOIN profiles p ON p.id = w.profile_id
                        WHERE w.id = v_worker_record;

                        RETURN QUERY SELECT v_current_slot, v_slot_end, v_worker_record, v_worker_name;
                    END;
                END IF;

                v_current_slot := v_current_slot + v_slot_interval;
                v_slot_end := v_current_slot + v_duration;
            END LOOP;
        END;
    END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to assign worker to booking
CREATE OR REPLACE FUNCTION assign_worker_to_booking(
    p_booking_id UUID,
    p_worker_id UUID,
    p_user_id UUID
) RETURNS VOID AS $$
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

    IF v_worker.status != 'available' THEN
        RAISE EXCEPTION 'Worker is not available';
    END IF;

    -- Check for conflicts
    IF EXISTS (
        SELECT 1 FROM bookings
        WHERE worker_id = p_worker_id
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

    UPDATE workers
    SET status = 'busy', updated_at = NOW()
    WHERE id = p_worker_id;

    INSERT INTO audit_logs (business_id, actor_id, action, entity, entity_id, metadata)
    VALUES (v_business_id, p_user_id, 'WORKER_ASSIGNED', 'booking', p_booking_id, jsonb_build_object('worker_id', p_worker_id));

    -- Notify worker (notifications.user_id references auth.users)
    INSERT INTO notifications (business_id, user_id, type, title, message, reference_type, reference_id)
    SELECT v_business_id, p.user_id, 'booking_assigned', 'New Job Assigned', 'You have been assigned to a new job', 'booking', p_booking_id
    FROM workers w JOIN profiles p ON p.id = w.profile_id
    WHERE w.id = p_worker_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to start job
CREATE OR REPLACE FUNCTION start_job(
    p_booking_id UUID,
    p_user_id UUID
) RETURNS VOID AS $$
DECLARE
    v_booking bookings%ROWTYPE;
    v_worker_id UUID;
BEGIN
    SELECT * INTO v_booking FROM bookings WHERE id = p_booking_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Booking not found'; END IF;

    SELECT w.id INTO v_worker_id
    FROM workers w
    JOIN profiles p ON p.id = w.profile_id
    WHERE p.user_id = p_user_id
    AND w.business_id = v_booking.business_id;

    IF NOT FOUND THEN RAISE EXCEPTION 'Worker not found'; END IF;
    IF v_booking.worker_id != v_worker_id THEN RAISE EXCEPTION 'Not authorized'; END IF;
    IF v_booking.status != 'assigned' THEN RAISE EXCEPTION 'Booking must be assigned to start'; END IF;

    UPDATE bookings SET status = 'in_progress', updated_at = NOW() WHERE id = p_booking_id;

    INSERT INTO audit_logs (business_id, actor_id, action, entity, entity_id, metadata)
    VALUES (v_booking.business_id, p_user_id, 'JOB_STARTED', 'booking', p_booking_id, '{}');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to create sale with inventory deduction
CREATE OR REPLACE FUNCTION create_sale_transaction(
    p_business_id UUID,
    p_customer_id UUID,
    p_sale_items JSONB,
    p_payment_method TEXT,
    p_payment_reference TEXT,
    p_notes TEXT,
    p_user_id UUID
) RETURNS UUID AS $$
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

        SELECT * INTO v_product FROM products WHERE id = v_product_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Product not found: %', v_product_id; END IF;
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
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to create expense with splits
CREATE OR REPLACE FUNCTION create_expense_transaction(
    p_business_id UUID,
    p_group_id UUID,
    p_category_id UUID,
    p_payer_id UUID,
    p_amount NUMERIC,
    p_description TEXT,
    p_expense_date DATE,
    p_split_type TEXT,
    p_splits JSONB,
    p_inventory_item_id UUID,
    p_user_id UUID
) RETURNS UUID AS $$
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
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to record payment and update invoice
CREATE OR REPLACE FUNCTION record_payment_transaction(
    p_invoice_id UUID,
    p_amount NUMERIC,
    p_payment_method TEXT,
    p_payment_reference TEXT,
    p_notes TEXT,
    p_user_id UUID
) RETURNS VOID AS $$
DECLARE
    v_invoice invoices%ROWTYPE;
    v_new_paid NUMERIC;
    v_new_remaining NUMERIC;
    v_new_status TEXT;
BEGIN
    SELECT * INTO v_invoice FROM invoices WHERE id = p_invoice_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found'; END IF;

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
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to settle wallet
CREATE OR REPLACE FUNCTION settle_wallet_transaction(
    p_group_id UUID,
    p_from_user_id UUID,
    p_to_user_id UUID,
    p_amount NUMERIC,
    p_payment_method TEXT,
    p_reference TEXT,
    p_notes TEXT,
    p_user_id UUID
) RETURNS VOID AS $$
DECLARE
    v_business_id UUID;
BEGIN
    SELECT business_id INTO v_business_id FROM expense_groups WHERE id = p_group_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Group not found'; END IF;

    -- Verify both users are members
    IF NOT EXISTS (SELECT 1 FROM expense_group_members WHERE group_id = p_group_id AND user_id = p_from_user_id) THEN
        RAISE EXCEPTION 'From user is not a member of this group';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM expense_group_members WHERE group_id = p_group_id AND user_id = p_to_user_id) THEN
        RAISE EXCEPTION 'To user is not a member of this group';
    END IF;

    -- Record settlement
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
    UPDATE expense_splits
    SET is_settled = TRUE, settled_at = NOW()
    WHERE expense_id IN (SELECT id FROM expenses WHERE group_id = p_group_id)
    AND user_id = p_from_user_id
    AND is_settled = FALSE
    AND amount <= p_amount; -- Simplified - in reality would need proper allocation

    INSERT INTO audit_logs (business_id, actor_id, action, entity, entity_id, metadata)
    VALUES (v_business_id, p_user_id, 'WALLET_SETTLED', 'settlement', p_group_id, jsonb_build_object('from_user', p_from_user_id, 'to_user', p_to_user_id, 'amount', p_amount));
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

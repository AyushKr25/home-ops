-- 002_auth_and_rls.sql
-- Row Level Security policies for multi-tenant isolation

-- Enable RLS on all tables
ALTER TABLE businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE business_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE workers ENABLE ROW LEVEL SECURITY;
ALTER TABLE worker_working_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE blocked_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense_group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense_splits ENABLE ROW LEVEL SECURITY;
ALTER TABLE settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_insights ENABLE ROW LEVEL SECURITY;

-- Helper function to get current user's business_id
CREATE OR REPLACE FUNCTION get_current_business_id()
RETURNS UUID AS $$
DECLARE
    business_uuid UUID;
BEGIN
    SELECT bm.business_id INTO business_uuid
    FROM business_members bm
    WHERE bm.user_id = auth.uid()
    LIMIT 1;
    RETURN business_uuid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Helper function to check if user is business admin
CREATE OR REPLACE FUNCTION is_business_admin()
RETURNS BOOLEAN AS $$
DECLARE
    member_role TEXT;
BEGIN
    SELECT bm.role INTO member_role
    FROM business_members bm
    WHERE bm.user_id = auth.uid()
    AND bm.business_id = get_current_business_id()
    LIMIT 1;
    RETURN member_role = 'business_admin';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Helper function to check if user is worker
CREATE OR REPLACE FUNCTION is_worker()
RETURNS BOOLEAN AS $$
DECLARE
    member_role TEXT;
BEGIN
    SELECT bm.role INTO member_role
    FROM business_members bm
    WHERE bm.user_id = auth.uid()
    AND bm.business_id = get_current_business_id()
    LIMIT 1;
    RETURN member_role = 'worker';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Helper function to get current user's profile_id
CREATE OR REPLACE FUNCTION get_current_profile_id()
RETURNS UUID AS $$
DECLARE
    profile_uuid UUID;
BEGIN
    SELECT p.id INTO profile_uuid
    FROM profiles p
    WHERE p.user_id = auth.uid()
    LIMIT 1;
    RETURN profile_uuid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Helper function to get worker_id for current user
CREATE OR REPLACE FUNCTION get_current_worker_id()
RETURNS UUID AS $$
DECLARE
    worker_uuid UUID;
BEGIN
    SELECT w.id INTO worker_uuid
    FROM workers w
    WHERE w.profile_id = get_current_profile_id()
    LIMIT 1;
    RETURN worker_uuid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Helper function to get customer_id for current user
CREATE OR REPLACE FUNCTION get_current_customer_id()
RETURNS UUID AS $$
DECLARE
    customer_uuid UUID;
BEGIN
    SELECT c.id INTO customer_uuid
    FROM customers c
    WHERE c.profile_id = get_current_profile_id()
    LIMIT 1;
    RETURN customer_uuid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================
-- BUSINESSES
-- ============================================
CREATE POLICY "business_admin_select" ON businesses
    FOR SELECT USING (id = get_current_business_id());

CREATE POLICY "business_admin_insert" ON businesses
    FOR INSERT WITH CHECK (true); -- Handled by signup flow

CREATE POLICY "business_admin_update" ON businesses
    FOR UPDATE USING (id = get_current_business_id() AND is_business_admin());

-- ============================================
-- PROFILES
-- ============================================
CREATE POLICY "profile_self_select" ON profiles
    FOR SELECT USING (user_id = auth.uid() OR business_id = get_current_business_id());

CREATE POLICY "profile_self_insert" ON profiles
    FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY "profile_self_update" ON profiles
    FOR UPDATE USING (user_id = auth.uid());

CREATE POLICY "business_admin_manage_profiles" ON profiles
    FOR ALL USING (business_id = get_current_business_id() AND is_business_admin());

-- ============================================
-- BUSINESS MEMBERS
-- ============================================
CREATE POLICY "business_member_select" ON business_members
    FOR SELECT USING (business_id = get_current_business_id());

CREATE POLICY "business_admin_manage_members" ON business_members
    FOR ALL USING (business_id = get_current_business_id() AND is_business_admin());

-- ============================================
-- SERVICE CATEGORIES
-- ============================================
CREATE POLICY "service_category_business_select" ON service_categories
    FOR SELECT USING (business_id = get_current_business_id());

CREATE POLICY "service_category_business_admin_manage" ON service_categories
    FOR ALL USING (business_id = get_current_business_id() AND is_business_admin());

-- ============================================
-- SERVICES
-- ============================================
CREATE POLICY "service_business_select" ON services
    FOR SELECT USING (business_id = get_current_business_id());

CREATE POLICY "service_business_admin_manage" ON services
    FOR ALL USING (business_id = get_current_business_id() AND is_business_admin());

CREATE POLICY "service_customer_view_active" ON services
    FOR SELECT USING (business_id = get_current_business_id() AND is_active = true);

-- ============================================
-- SERVICE MATERIALS
-- ============================================
CREATE POLICY "service_material_business_select" ON service_materials
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM services s
            WHERE s.id = service_materials.service_id
            AND s.business_id = get_current_business_id()
        )
    );

CREATE POLICY "service_material_business_admin_manage" ON service_materials
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM services s
            WHERE s.id = service_materials.service_id
            AND s.business_id = get_current_business_id()
            AND is_business_admin()
        )
    );

-- ============================================
-- WORKERS
-- ============================================
CREATE POLICY "worker_business_select" ON workers
    FOR SELECT USING (business_id = get_current_business_id());

CREATE POLICY "worker_business_admin_manage" ON workers
    FOR ALL USING (business_id = get_current_business_id() AND is_business_admin());

CREATE POLICY "worker_self_view" ON workers
    FOR SELECT USING (profile_id = get_current_profile_id());

-- ============================================
-- WORKER WORKING HOURS
-- ============================================
CREATE POLICY "worker_hours_business_select" ON worker_working_hours
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM workers w
            WHERE w.id = worker_working_hours.worker_id
            AND w.business_id = get_current_business_id()
        )
    );

CREATE POLICY "worker_hours_business_admin_manage" ON worker_working_hours
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM workers w
            WHERE w.id = worker_working_hours.worker_id
            AND w.business_id = get_current_business_id()
            AND is_business_admin()
        )
    );

CREATE POLICY "worker_hours_self_manage" ON worker_working_hours
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM workers w
            WHERE w.id = worker_working_hours.worker_id
            AND w.profile_id = get_current_profile_id()
        )
    );

-- ============================================
-- BLOCKED SLOTS
-- ============================================
CREATE POLICY "blocked_slot_business_select" ON blocked_slots
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM workers w
            WHERE w.id = blocked_slots.worker_id
            AND w.business_id = get_current_business_id()
        )
    );

CREATE POLICY "blocked_slot_business_admin_manage" ON blocked_slots
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM workers w
            WHERE w.id = blocked_slots.worker_id
            AND w.business_id = get_current_business_id()
            AND is_business_admin()
        )
    );

CREATE POLICY "blocked_slot_worker_self_manage" ON blocked_slots
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM workers w
            WHERE w.id = blocked_slots.worker_id
            AND w.profile_id = get_current_profile_id()
        )
    );

-- ============================================
-- CUSTOMERS
-- ============================================
CREATE POLICY "customer_business_select" ON customers
    FOR SELECT USING (business_id = get_current_business_id());

CREATE POLICY "customer_business_admin_manage" ON customers
    FOR ALL USING (business_id = get_current_business_id() AND is_business_admin());

CREATE POLICY "customer_self_view" ON customers
    FOR SELECT USING (profile_id = get_current_profile_id());

CREATE POLICY "customer_self_update" ON customers
    FOR UPDATE USING (profile_id = get_current_profile_id());

-- ============================================
-- BOOKINGS
-- ============================================
CREATE POLICY "booking_business_select" ON bookings
    FOR SELECT USING (business_id = get_current_business_id());

CREATE POLICY "booking_business_admin_manage" ON bookings
    FOR ALL USING (business_id = get_current_business_id() AND is_business_admin());

CREATE POLICY "booking_customer_view_own" ON bookings
    FOR SELECT USING (customer_id = get_current_customer_id());

CREATE POLICY "booking_worker_view_assigned" ON bookings
    FOR SELECT USING (worker_id = get_current_worker_id());

CREATE POLICY "booking_customer_create" ON bookings
    FOR INSERT WITH CHECK (
        business_id = get_current_business_id()
        AND customer_id = get_current_customer_id()
    );

-- ============================================
-- INVENTORY CATEGORIES
-- ============================================
CREATE POLICY "inventory_category_business_select" ON inventory_categories
    FOR SELECT USING (business_id = get_current_business_id());

CREATE POLICY "inventory_category_business_admin_manage" ON inventory_categories
    FOR ALL USING (business_id = get_current_business_id() AND is_business_admin());

-- ============================================
-- INVENTORY ITEMS
-- ============================================
CREATE POLICY "inventory_item_business_select" ON inventory_items
    FOR SELECT USING (business_id = get_current_business_id());

CREATE POLICY "inventory_item_business_admin_manage" ON inventory_items
    FOR ALL USING (business_id = get_current_business_id() AND is_business_admin());

CREATE POLICY "inventory_item_worker_view" ON inventory_items
    FOR SELECT USING (business_id = get_current_business_id() AND is_worker());

-- ============================================
-- PRODUCT CATEGORIES
-- ============================================
CREATE POLICY "product_category_business_select" ON product_categories
    FOR SELECT USING (business_id = get_current_business_id());

CREATE POLICY "product_category_business_admin_manage" ON product_categories
    FOR ALL USING (business_id = get_current_business_id() AND is_business_admin());

-- ============================================
-- PRODUCTS
-- ============================================
CREATE POLICY "product_business_select" ON products
    FOR SELECT USING (business_id = get_current_business_id());

CREATE POLICY "product_business_admin_manage" ON products
    FOR ALL USING (business_id = get_current_business_id() AND is_business_admin());

CREATE POLICY "product_customer_view_active" ON products
    FOR SELECT USING (business_id = get_current_business_id() AND is_active = true);

-- ============================================
-- INVENTORY MOVEMENTS
-- ============================================
CREATE POLICY "inventory_movement_business_select" ON inventory_movements
    FOR SELECT USING (business_id = get_current_business_id());

CREATE POLICY "inventory_movement_business_admin_manage" ON inventory_movements
    FOR ALL USING (business_id = get_current_business_id() AND is_business_admin());

CREATE POLICY "inventory_movement_worker_view" ON inventory_movements
    FOR SELECT USING (business_id = get_current_business_id() AND is_worker());

-- ============================================
-- INVENTORY USAGE
-- ============================================
CREATE POLICY "inventory_usage_business_select" ON inventory_usage
    FOR SELECT USING (business_id = get_current_business_id());

CREATE POLICY "inventory_usage_business_admin_manage" ON inventory_usage
    FOR ALL USING (business_id = get_current_business_id() AND is_business_admin());

-- ============================================
-- SALES
-- ============================================
CREATE POLICY "sale_business_select" ON sales
    FOR SELECT USING (business_id = get_current_business_id());

CREATE POLICY "sale_business_admin_manage" ON sales
    FOR ALL USING (business_id = get_current_business_id() AND is_business_admin());

CREATE POLICY "sale_customer_view_own" ON sales
    FOR SELECT USING (customer_id = get_current_customer_id());

-- ============================================
-- SALE ITEMS
-- ============================================
CREATE POLICY "sale_item_business_select" ON sale_items
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM sales s
            WHERE s.id = sale_items.sale_id
            AND s.business_id = get_current_business_id()
        )
    );

CREATE POLICY "sale_item_business_admin_manage" ON sale_items
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM sales s
            WHERE s.id = sale_items.sale_id
            AND s.business_id = get_current_business_id()
            AND is_business_admin()
        )
    );

-- ============================================
-- INVOICES
-- ============================================
CREATE POLICY "invoice_business_select" ON invoices
    FOR SELECT USING (business_id = get_current_business_id());

CREATE POLICY "invoice_business_admin_manage" ON invoices
    FOR ALL USING (business_id = get_current_business_id() AND is_business_admin());

CREATE POLICY "invoice_customer_view_own" ON invoices
    FOR SELECT USING (customer_id = get_current_customer_id());

-- ============================================
-- INVOICE ITEMS
-- ============================================
CREATE POLICY "invoice_item_business_select" ON invoice_items
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM invoices i
            WHERE i.id = invoice_items.invoice_id
            AND i.business_id = get_current_business_id()
        )
    );

CREATE POLICY "invoice_item_business_admin_manage" ON invoice_items
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM invoices i
            WHERE i.id = invoice_items.invoice_id
            AND i.business_id = get_current_business_id()
            AND is_business_admin()
        )
    );

-- ============================================
-- PAYMENTS
-- ============================================
CREATE POLICY "payment_business_select" ON payments
    FOR SELECT USING (business_id = get_current_business_id());

CREATE POLICY "payment_business_admin_manage" ON payments
    FOR ALL USING (business_id = get_current_business_id() AND is_business_admin());

CREATE POLICY "payment_customer_view_own" ON payments
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM invoices i
            WHERE i.id = payments.invoice_id
            AND i.customer_id = get_current_customer_id()
        )
    );

-- ============================================
-- EXPENSE CATEGORIES
-- ============================================
CREATE POLICY "expense_category_business_select" ON expense_categories
    FOR SELECT USING (business_id = get_current_business_id());

CREATE POLICY "expense_category_business_admin_manage" ON expense_categories
    FOR ALL USING (business_id = get_current_business_id() AND is_business_admin());

-- ============================================
-- EXPENSE GROUPS
-- ============================================
CREATE POLICY "expense_group_member_select" ON expense_groups
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM expense_group_members egm
            WHERE egm.group_id = expense_groups.id
            AND egm.user_id = auth.uid()
        )
    );

CREATE POLICY "expense_group_business_admin_manage" ON expense_groups
    FOR ALL USING (business_id = get_current_business_id() AND is_business_admin());

CREATE POLICY "expense_group_creator_manage" ON expense_groups
    FOR ALL USING (created_by = auth.uid());

-- ============================================
-- EXPENSE GROUP MEMBERS
-- ============================================
CREATE POLICY "expense_group_member_select" ON expense_group_members
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM expense_group_members egm2
            WHERE egm2.group_id = expense_group_members.group_id
            AND egm2.user_id = auth.uid()
        )
    );

CREATE POLICY "expense_group_member_admin_manage" ON expense_group_members
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM expense_groups eg
            WHERE eg.id = expense_group_members.group_id
            AND eg.business_id = get_current_business_id()
            AND is_business_admin()
        )
    );

-- ============================================
-- EXPENSES
-- ============================================
CREATE POLICY "expense_business_select" ON expenses
    FOR SELECT USING (business_id = get_current_business_id());

CREATE POLICY "expense_business_admin_manage" ON expenses
    FOR ALL USING (business_id = get_current_business_id() AND is_business_admin());

CREATE POLICY "expense_group_member_view" ON expenses
    FOR SELECT USING (
        group_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM expense_group_members egm
            WHERE egm.group_id = expenses.group_id
            AND egm.user_id = auth.uid()
        )
    );

CREATE POLICY "expense_payer_view" ON expenses
    FOR SELECT USING (payer_id = auth.uid());

CREATE POLICY "expense_creator_insert" ON expenses
    FOR INSERT WITH CHECK (business_id = get_current_business_id() AND created_by = auth.uid());

-- ============================================
-- EXPENSE SPLITS
-- ============================================
CREATE POLICY "expense_split_business_select" ON expense_splits
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM expenses e
            WHERE e.id = expense_splits.expense_id
            AND e.business_id = get_current_business_id()
        )
    );

CREATE POLICY "expense_split_business_admin_manage" ON expense_splits
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM expenses e
            WHERE e.id = expense_splits.expense_id
            AND e.business_id = get_current_business_id()
            AND is_business_admin()
        )
    );

CREATE POLICY "expense_split_user_view_own" ON expense_splits
    FOR SELECT USING (user_id = auth.uid());

-- ============================================
-- SETTLEMENTS
-- ============================================
CREATE POLICY "settlement_business_select" ON settlements
    FOR SELECT USING (business_id = get_current_business_id());

CREATE POLICY "settlement_business_admin_manage" ON settlements
    FOR ALL USING (business_id = get_current_business_id() AND is_business_admin());

CREATE POLICY "settlement_participant_view" ON settlements
    FOR SELECT USING (from_user_id = auth.uid() OR to_user_id = auth.uid());

-- ============================================
-- TASKS
-- ============================================
CREATE POLICY "task_business_select" ON tasks
    FOR SELECT USING (business_id = get_current_business_id());

CREATE POLICY "task_business_admin_manage" ON tasks
    FOR ALL USING (business_id = get_current_business_id() AND is_business_admin());

CREATE POLICY "task_assignee_view" ON tasks
    FOR SELECT USING (assignee_id = auth.uid());

CREATE POLICY "task_creator_view" ON tasks
    FOR SELECT USING (created_by = auth.uid());

CREATE POLICY "task_assignee_update" ON tasks
    FOR UPDATE USING (assignee_id = auth.uid() OR created_by = auth.uid() OR is_business_admin());

-- ============================================
-- NOTIFICATIONS
-- ============================================
CREATE POLICY "notification_user_select" ON notifications
    FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "notification_business_admin_manage" ON notifications
    FOR ALL USING (business_id = get_current_business_id() AND is_business_admin());

CREATE POLICY "notification_user_update" ON notifications
    FOR UPDATE USING (user_id = auth.uid());

-- ============================================
-- AUDIT LOGS
-- ============================================
CREATE POLICY "audit_log_business_select" ON audit_logs
    FOR SELECT USING (business_id = get_current_business_id() AND is_business_admin());

-- ============================================
-- AI CONVERSATIONS
-- ============================================
CREATE POLICY "ai_conversation_user_select" ON ai_conversations
    FOR SELECT USING (user_id = auth.uid() AND business_id = get_current_business_id());

CREATE POLICY "ai_conversation_user_insert" ON ai_conversations
    FOR INSERT WITH CHECK (user_id = auth.uid() AND business_id = get_current_business_id());

CREATE POLICY "ai_conversation_user_update" ON ai_conversations
    FOR UPDATE USING (user_id = auth.uid() AND business_id = get_current_business_id());

CREATE POLICY "ai_conversation_user_delete" ON ai_conversations
    FOR DELETE USING (user_id = auth.uid() AND business_id = get_current_business_id());

-- ============================================
-- AI MESSAGES
-- ============================================
CREATE POLICY "ai_message_user_select" ON ai_messages
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM ai_conversations ac
            WHERE ac.id = ai_messages.conversation_id
            AND ac.user_id = auth.uid()
            AND ac.business_id = get_current_business_id()
        )
    );

CREATE POLICY "ai_message_user_insert" ON ai_messages
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1 FROM ai_conversations ac
            WHERE ac.id = ai_messages.conversation_id
            AND ac.user_id = auth.uid()
            AND ac.business_id = get_current_business_id()
        )
    );

-- ============================================
-- AI INSIGHTS
-- ============================================
CREATE POLICY "ai_insight_business_select" ON ai_insights
    FOR SELECT USING (business_id = get_current_business_id() AND is_business_admin());

-- ============================================
-- EXCLUSION CONSTRAINT FOR BOOKINGS (prevent double booking)
-- ============================================
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE bookings ADD CONSTRAINT no_overlapping_bookings
    EXCLUDE USING GIST (
        worker_id WITH =,
        tsrange((booking_date + start_time), (booking_date + end_time)) WITH &&
    ) WHERE (status IN ('pending', 'assigned', 'in_progress'));

-- Grant permissions for authenticated users
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;
-- ============================================
-- FIX: expense_group_members self-referencing policy caused infinite RLS recursion.
-- Group membership checks go through a SECURITY DEFINER helper instead.
-- ============================================
CREATE OR REPLACE FUNCTION is_group_member(p_group_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM expense_group_members egm
    WHERE egm.group_id = p_group_id
    AND egm.user_id = auth.uid()
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE;

DROP POLICY IF EXISTS "expense_group_member_select" ON expense_group_members;
CREATE POLICY "expense_group_member_select" ON expense_group_members
    FOR SELECT USING (is_group_member(group_id));

DROP POLICY IF EXISTS "expense_group_select" ON expense_groups;
DROP POLICY IF EXISTS "expense_group_member_select" ON expense_groups;
CREATE POLICY "expense_group_select" ON expense_groups
    FOR SELECT USING (is_group_member(id));

DROP POLICY IF EXISTS "expense_group_member_view" ON expenses;
CREATE POLICY "expense_group_member_view" ON expenses
    FOR SELECT USING (group_id IS NOT NULL AND is_group_member(group_id));

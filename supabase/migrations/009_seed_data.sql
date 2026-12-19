-- 009_seed_data.sql
-- Seed data for demo

-- Insert a demo business
INSERT INTO businesses (id, name, slug, description, address, phone, email, timezone)
VALUES (
    '11111111-1111-1111-1111-111111111111',
    'HomeOps',
    'homeops-demo',
    'Professional home cleaning and maintenance services',
    null, null, null,
    'Asia/Kolkata'
) ON CONFLICT (id) DO NOTHING;

-- Auth enrollment is handled by a trigger, never by this seed.
-- The profiles will be created when users sign up

-- Service categories
INSERT INTO service_categories (id, business_id, name, description, display_order) VALUES
    ('22222222-2222-2222-2222-222222222221', '11111111-1111-1111-1111-111111111111', 'Cleaning', 'Home cleaning services', 1),
    ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'Maintenance', 'Home maintenance services', 2),
    ('22222222-2222-2222-2222-222222222223', '11111111-1111-1111-1111-111111111111', 'Home Care', 'Specialized home care services', 3)
ON CONFLICT (id) DO NOTHING;

-- Services
INSERT INTO services (id, business_id, category_id, name, description, price, duration_minutes, rating, is_active) VALUES
    ('33333333-3333-3333-3333-333333333331', '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222221', 'Deep Home Cleaning', 'Complete deep cleaning of entire home including all rooms, kitchen, bathrooms', 1499, 180, 4.8, true),
    ('33333333-3333-3333-3333-333333333332', '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222221', 'Bathroom Cleaning', 'Deep cleaning and sanitization of all bathrooms', 799, 90, 4.7, true),
    ('33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222221', 'Kitchen Cleaning', 'Thorough kitchen cleaning including appliances, cabinets, and surfaces', 999, 120, 4.8, true)
ON CONFLICT (id) DO NOTHING;

-- Inventory categories
INSERT INTO inventory_categories (id, business_id, name, description) VALUES
    ('44444444-4444-4444-4444-444444444441', '11111111-1111-1111-1111-111111111111', 'Cleaning Solutions', 'Liquid cleaning agents and solutions'),
    ('44444444-4444-4444-4444-444444444442', '11111111-1111-1111-1111-111111111111', 'Cleaning Supplies', 'Physical cleaning tools and supplies'),
    ('44444444-4444-4444-4444-444444444443', '11111111-1111-1111-1111-111111111111', 'Consumables', 'Disposable items used during services')
ON CONFLICT (id) DO NOTHING;

-- Inventory items (materials consumed by services)
INSERT INTO inventory_items (id, business_id, category_id, name, description, sku, unit, purchase_cost, selling_price, current_stock, reorder_level, is_active) VALUES
    ('55555555-5555-5555-5555-555555555551', '11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444441', 'Floor Cleaner', 'Multi-surface floor cleaning solution', 'FC-001', 'L', 120, 180, 4.2, 2.0, true),
    ('55555555-5555-5555-5555-555555555552', '11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444441', 'Disinfectant', 'Hospital-grade disinfectant solution', 'DS-001', 'L', 150, 220, 1.1, 2.0, true),
    ('55555555-5555-5555-5555-555555555553', '11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444441', 'Glass Cleaner', 'Streak-free glass and mirror cleaner', 'GC-001', 'L', 100, 150, 3.8, 1.0, true),
    ('55555555-5555-5555-5555-555555555554', '11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444443', 'Garbage Bags', 'Heavy-duty garbage bags (pack of 10)', 'GB-001', 'pack', 80, 120, 42, 20, true)
ON CONFLICT (id) DO NOTHING;

-- Product categories
INSERT INTO product_categories (id, business_id, name, description) VALUES
    ('66666666-6666-6666-6666-666666666661', '11111111-1111-1111-1111-111111111111', 'Cleaning Tools', 'Reusable cleaning tools and equipment'),
    ('66666666-6666-6666-6666-666666666662', '11111111-1111-1111-1111-111111111111', 'Protective Gear', 'Gloves, masks, and protective equipment')
ON CONFLICT (id) DO NOTHING;

-- Products (sellable items)
INSERT INTO products (id, business_id, category_id, name, description, sku, unit, purchase_cost, selling_price, current_stock, reorder_level, is_active) VALUES
    ('77777777-7777-7777-7777-777777777771', '11111111-1111-1111-1111-111111111111', '66666666-6666-6666-6666-666666666661', 'Cleaning Gloves', 'Reusable rubber cleaning gloves (pair)', 'CG-001', 'pair', 50, 99, 50, 10, true),
    ('77777777-7777-7777-7777-777777777772', '11111111-1111-1111-1111-111111111111', '66666666-6666-6666-6666-666666666661', 'Microfiber Cloth', 'Premium microfiber cleaning cloths (pack of 5)', 'MC-001', 'pack', 80, 149, 30, 5, true),
    ('77777777-7777-7777-7777-777777777773', '11111111-1111-1111-1111-111111111111', '66666666-6666-6666-6666-666666666661', 'Scrub Pads', 'Non-scratch scrub pads (pack of 3)', 'SP-001', 'pack', 60, 119, 40, 8, true),
    ('77777777-7777-7777-7777-777777777774', '11111111-1111-1111-1111-111111111111', '66666666-6666-6666-6666-666666666661', 'Mop Heads', 'Replaceable microfiber mop heads (pack of 2)', 'MH-001', 'pack', 120, 199, 25, 5, true)
ON CONFLICT (id) DO NOTHING;

-- Service materials (what each service consumes)
INSERT INTO service_materials (service_id, inventory_item_id, quantity, unit) VALUES
    -- Deep Home Cleaning
    ('33333333-3333-3333-3333-333333333331', '55555555-5555-5555-5555-555555555551', 0.2, 'L'),  -- Floor Cleaner 200ml
    ('33333333-3333-3333-3333-333333333331', '55555555-5555-5555-5555-555555555552', 0.15, 'L'), -- Disinfectant 150ml
    ('33333333-3333-3333-3333-333333333331', '55555555-5555-5555-5555-555555555553', 0.1, 'L'),  -- Glass Cleaner 100ml
    ('33333333-3333-3333-3333-333333333331', '55555555-5555-5555-5555-555555555554', 5, 'units'), -- Garbage Bags 5
    -- Bathroom Cleaning
    ('33333333-3333-3333-3333-333333333332', '55555555-5555-5555-5555-555555555552', 0.12, 'L'), -- Disinfectant 120ml
    ('33333333-3333-3333-3333-333333333332', '55555555-5555-5555-5555-555555555554', 3, 'units'), -- Garbage Bags 3
    -- Kitchen Cleaning
    ('33333333-3333-3333-3333-333333333333', '55555555-5555-5555-5555-555555555551', 0.15, 'L'), -- Floor Cleaner 150ml
    ('33333333-3333-3333-3333-333333333333', '55555555-5555-5555-5555-555555555552', 0.1, 'L'),  -- Disinfectant 100ml
    ('33333333-3333-3333-3333-333333333333', '55555555-5555-5555-5555-555555555554', 2, 'units')  -- Garbage Bags 2
ON CONFLICT (service_id, inventory_item_id) DO NOTHING;

-- Expense categories
INSERT INTO expense_categories (id, business_id, name, description) VALUES
    ('88888888-8888-8888-8888-888888888881', '11111111-1111-1111-1111-111111111111', 'Supplies', 'Cleaning supplies and materials'),
    ('88888888-8888-8888-8888-888888888882', '11111111-1111-1111-1111-111111111111', 'Transportation', 'Fuel and vehicle expenses'),
    ('88888888-8888-8888-8888-888888888883', '11111111-1111-1111-1111-111111111111', 'Equipment', 'Tools and equipment purchases'),
    ('88888888-8888-8888-8888-888888888884', '11111111-1111-1111-1111-111111111111', 'Office', 'Office expenses and utilities'),
    ('88888888-8888-8888-8888-888888888885', '11111111-1111-1111-1111-111111111111', 'Emergency', 'Emergency purchases')
ON CONFLICT (id) DO NOTHING;

-- Note: The following data (workers, customers, bookings, etc.) would be created dynamically
-- when users sign up and interact with the application. This seed file only creates
-- the reference data that doesn't depend on specific user accounts.

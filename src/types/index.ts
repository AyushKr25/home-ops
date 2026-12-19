export type UserRole = 'customer' | 'worker' | 'business_admin' | 'group_member'

export type BookingStatus = 'pending' | 'assigned' | 'in_progress' | 'completed' | 'cancelled'
export type WorkerStatus = 'available' | 'busy' | 'offline'
export type InvoiceStatus = 'pending' | 'partial' | 'paid' | 'overdue'
export type PaymentMethod = 'upi' | 'cash' | 'bank_transfer' | 'card' | 'other'
export type TaskStatus = 'todo' | 'in_progress' | 'blocked' | 'completed'
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent'
export type InventoryMovementType = 'purchase' | 'sale' | 'service_usage' | 'adjustment' | 'return' | 'waste'
export type ExpenseSplitType = 'equal' | 'percentage' | 'custom'

export interface Business {
  id: string
  name: string
  slug: string
  description: string | null
  address: string | null
  phone: string | null
  email: string | null
  timezone: string
  working_hours: WorkingHours
  created_at: string
  updated_at: string
}

export interface WorkingHours {
  monday: DaySchedule
  tuesday: DaySchedule
  wednesday: DaySchedule
  thursday: DaySchedule
  friday: DaySchedule
  saturday: DaySchedule
  sunday: DaySchedule
}

export interface DaySchedule {
  is_working: boolean
  start_time: string | null
  end_time: string | null
  break_start: string | null
  break_end: string | null
}

export interface Profile {
  id: string
  user_id: string
  business_id: string | null
  full_name: string
  email: string
  phone: string | null
  avatar_url: string | null
  role: UserRole
  created_at: string
  updated_at: string
}

export interface BusinessMember {
  id: string
  business_id: string
  user_id: string
  profile_id: string
  role: UserRole
  joined_at: string
}

export interface ServiceCategory {
  id: string
  business_id: string
  name: string
  description: string | null
  display_order: number
  created_at: string
  updated_at: string
}

export interface Service {
  id: string
  business_id: string
  category_id: string
  name: string
  description: string | null
  price: number
  duration_minutes: number
  rating: number
  is_active: boolean
  image_url: string | null
  created_at: string
  updated_at: string
  category?: ServiceCategory
  materials?: ServiceMaterial[]
}

export interface ServiceMaterial {
  id: string
  service_id: string
  inventory_item_id: string
  quantity: number
  unit: string
  inventory_item?: InventoryItem
}

export interface Worker {
  id: string
  business_id: string
  profile_id: string
  rating: number
  status: WorkerStatus
  skills: string[]
  bio: string | null
  is_active: boolean
  created_at: string
  updated_at: string
  profile?: Profile
  working_hours?: WorkerWorkingHours[]
}

export interface WorkerWorkingHours {
  id: string
  worker_id: string
  day_of_week: number
  start_time: string
  end_time: string
  is_working: boolean
}

export interface BlockedSlot {
  id: string
  worker_id: string
  start_time: string
  end_time: string
  reason: string | null
  created_at: string
}

export interface Customer {
  id: string
  business_id: string
  profile_id: string
  address: string | null
  city: string | null
  state: string | null
  pincode: string | null
  notes: string | null
  created_at: string
  updated_at: string
  profile?: Profile
}

export interface Booking {
  id: string
  business_id: string
  customer_id: string
  service_id: string
  worker_id: string | null
  booking_date: string
  start_time: string
  end_time: string
  status: BookingStatus
  address: string
  notes: string | null
  total_amount: number
  created_at: string
  updated_at: string
  customer?: Customer
  service?: Service
  worker?: Worker
  invoice?: Invoice
}

export interface InventoryCategory {
  id: string
  business_id: string
  name: string
  description: string | null
  created_at: string
  updated_at: string
}

export interface InventoryItem {
  id: string
  business_id: string
  category_id: string
  name: string
  description: string | null
  sku: string
  unit: string
  purchase_cost: number
  selling_price: number
  current_stock: number
  reorder_level: number
  is_active: boolean
  image_url: string | null
  created_at: string
  updated_at: string
  category?: InventoryCategory
}

export interface ProductCategory {
  id: string
  business_id: string
  name: string
  description: string | null
  created_at: string
  updated_at: string
}

export interface Product {
  id: string
  business_id: string
  category_id: string
  name: string
  description: string | null
  sku: string
  unit: string
  purchase_cost: number
  selling_price: number
  current_stock: number
  reorder_level: number
  is_active: boolean
  image_url: string | null
  created_at: string
  updated_at: string
  category?: ProductCategory
}

export interface InventoryMovement {
  id: string
  business_id: string
  inventory_item_id: string | null
  product_id: string | null
  type: InventoryMovementType
  quantity: number
  unit_cost: number
  total_cost: number
  reference_type: string | null
  reference_id: string | null
  notes: string | null
  created_by: string
  created_at: string
  inventory_item?: InventoryItem
  product?: Product
}

export interface InventoryUsage {
  id: string
  business_id: string
  booking_id: string
  inventory_item_id: string
  quantity_used: number
  unit_cost: number
  total_cost: number
  created_at: string
  inventory_item?: InventoryItem
}

export interface Sale {
  id: string
  business_id: string
  customer_id: string | null
  sale_date: string
  subtotal: number
  discount: number
  tax: number
  total: number
  payment_method: PaymentMethod
  payment_reference: string | null
  notes: string | null
  created_by: string
  created_at: string
  updated_at: string
  items?: SaleItem[]
  customer?: Customer
}

export interface SaleItem {
  id: string
  sale_id: string
  product_id: string
  quantity: number
  unit_price: number
  discount: number
  total: number
  product?: Product
}

export interface Invoice {
  id: string
  business_id: string
  customer_id: string
  booking_id: string | null
  invoice_number: string
  invoice_date: string
  due_date: string
  subtotal: number
  discount: number
  tax: number
  total: number
  paid_amount: number
  remaining_amount: number
  status: InvoiceStatus
  notes: string | null
  created_at: string
  updated_at: string
  customer?: Customer
  booking?: Booking
  items?: InvoiceItem[]
  payments?: Payment[]
}

export interface InvoiceItem {
  id: string
  invoice_id: string
  description: string
  quantity: number
  unit_price: number
  discount: number
  tax: number
  total: number
  reference_type: string | null
  reference_id: string | null
}

export interface Payment {
  invoice?: Invoice
  id: string
  business_id: string
  invoice_id: string
  amount: number
  payment_method: PaymentMethod
  payment_date: string
  payment_reference: string | null
  notes: string | null
  created_by: string
  created_at: string
}

export interface ExpenseCategory {
  id: string
  business_id: string
  name: string
  description: string | null
  created_at: string
  updated_at: string
}

export interface ExpenseGroup {
  id: string
  business_id: string
  name: string
  description: string | null
  created_by: string
  created_at: string
  updated_at: string
  members?: ExpenseGroupMember[]
}

export interface ExpenseGroupMember {
  id: string
  group_id: string
  user_id: string
  profile_id: string
  joined_at: string
  profile?: Profile
}

export interface Expense {
  id: string
  business_id: string
  group_id: string | null
  category_id: string
  payer_id: string
  amount: number
  description: string | null
  expense_date: string
  split_type: ExpenseSplitType
  inventory_item_id: string | null
  created_by: string
  created_at: string
  updated_at: string
  category?: ExpenseCategory
  group?: ExpenseGroup
  payer?: Profile
  splits?: ExpenseSplit[]
  inventory_item?: InventoryItem
}

export interface ExpenseSplit {
  id: string
  expense_id: string
  user_id: string
  profile_id: string
  amount: number
  percentage: number | null
  is_settled: boolean
  settled_at: string | null
  profile?: Profile
}

export interface Settlement {
  id: string
  business_id: string
  group_id: string
  from_user_id: string
  to_user_id: string
  amount: number
  settlement_date: string
  payment_method: PaymentMethod
  reference: string | null
  notes: string | null
  created_by: string
  created_at: string
  from_user?: Profile
  to_user?: Profile
}

export interface Task {
  id: string
  business_id: string
  title: string
  description: string | null
  status: TaskStatus
  priority: TaskPriority
  assignee_id: string | null
  created_by: string
  due_date: string | null
  category: string | null
  related_type: string | null
  related_id: string | null
  completed_at: string | null
  created_at: string
  updated_at: string
  assignee?: Profile
  creator?: Profile
}

export interface Notification {
  id: string
  business_id: string
  user_id: string
  type: string
  title: string
  message: string
  reference_type: string | null
  reference_id: string | null
  is_read: boolean
  created_at: string
}

export interface AuditLog {
  id: string
  business_id: string
  actor_id: string
  action: string
  entity: string
  entity_id: string
  metadata: Record<string, unknown>
  created_at: string
}

export interface AIConversation {
  id: string
  business_id: string
  user_id: string
  title: string | null
  created_at: string
  updated_at: string
  messages?: AIMessage[]
}

export interface AIMessage {
  id: string
  conversation_id: string
  role: 'user' | 'assistant'
  content: string
  metadata: Record<string, unknown> | null
  created_at: string
}

export interface AIInsight {
  id: string
  business_id: string
  type: string
  title: string
  description: string
  data: Record<string, unknown>
  priority: 'low' | 'medium' | 'high'
  is_read: boolean
  created_at: string
}

export interface DashboardMetrics {
  total_bookings: number
  todays_bookings: number
  completed_bookings: number
  revenue: number
  todays_sales: number
  weekly_sales: number
  outstanding_payments: number
  overdue_invoices: number
  low_stock_items: number
  out_of_stock_items: number
  available_workers: number
  pending_tasks: number
  overdue_tasks: number
  business_expenses: number
}

export interface ChartDataPoint {
  label: string
  value: number
  date?: string
}

export interface TopItem {
  id: string
  name: string
  value: number
  count?: number
}

export interface WorkerWorkload {
  worker_id: string
  worker_name: string
  jobs_count: number
  total_hours: number
}

export interface ServiceAnalytics {
  service_id: string
  service_name: string
  bookings_count: number
  revenue: number
  avg_rating: number
  completion_rate: number
}

export interface InventoryAnalytics {
  item_id: string
  item_name: string
  current_stock: number
  reorder_level: number
  consumption_rate: number
  days_until_reorder: number | null
  movement_count: number
}

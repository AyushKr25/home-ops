import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.117.2'

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
}
const reply = (data: unknown, status = 200) => Response.json(data, { headers, status })
const invalid = (error: string, status = 400) => reply({ error }, status)
const money = (n: number) =>
  Number.isFinite(n) && n > 0 && n <= 1e9 && Math.abs(n * 100 - Math.round(n * 100)) < 1e-6

async function belongs(db: SupabaseClient, table: string, id: string, org: string) {
  const { data } = await db.from(table).select('id').eq('business_id', org).eq('id', id).maybeSingle()
  return !!data
}

// Each entrypoint fixes the operation name. Identity and organization are never client inputs.
export function serve(operation: string, assistant?: typeof import('./assistant.ts').assistant) {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response(null, { headers })
    if (req.method !== 'POST') return invalid('Only POST is supported', 405)
    try {
      const url = Deno.env.get('SUPABASE_URL')!
      const root = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
      const auth = req.headers.get('Authorization') ?? ''
      if (!auth.startsWith('Bearer ')) return invalid('Sign in first', 401)
      const {
        data: { user },
        error,
      } = await root.auth.getUser(auth.slice(7))
      if (error || !user) return invalid('Sign in again', 401)
      // This client always uses the caller's access policies, including worker deactivation.
      const db = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
        global: { headers: { Authorization: auth } },
      })
      const { data: member } = await db
        .from('business_members')
        .select('business_id,role,profile_id')
        .eq('user_id', user.id)
        .single()
      if (!member) return invalid('This account does not have an active membership', 403)
      const org = member.business_id
      const actor = user.id
      const admin = member.role === 'business_admin'
      const worker = member.role === 'worker'
      const customer = member.role === 'customer'
      const raw = await req.text()
      if (raw.length > 24000) return invalid('Request too large', 413)
      let b
      try {
        b = JSON.parse(raw)
      } catch {
        return invalid('Invalid JSON')
      }
      if (!b || typeof b !== 'object') return invalid('Invalid request')
      const denied = () => invalid('This action is unavailable for your account', 403)
      const transaction = async (name: string, args: Record<string, unknown>) => {
        const { data, error } = await root.rpc(name, args)
        if (error) {
          if (error.code === '23P01') return invalid('That time was just reserved. Choose another time.', 409)
          if (error.code === '23514') return invalid('Check the stock level and amounts before continuing.')
          return invalid(error.code === 'P0001' ? error.message : 'Check the request details and try again.')
        }
        return reply({ success: true, id: data })
      }
      if (assistant && (operation === 'ai-chat' || operation === 'ai-insights')) {
        if (operation === 'ai-insights' && !admin) return denied()
        return await assistant({
          db,
          root,
          org,
          actor,
          role: member.role,
          insights: operation === 'ai-insights',
          b,
          invalid,
          reply,
        })
      }
      if (operation === 'get-available-slots' || operation === 'create-booking') {
        if (!customer && !admin) return denied()
        if (!(await belongs(db, 'services', b.service_id, org))) return invalid('Service unavailable')
        if (operation === 'get-available-slots') {
          const { data, error } = await root.rpc('get_available_slots', {
            p_service_id: b.service_id,
            p_booking_date: b.booking_date,
          })
          if (error) return invalid('Cannot load times for this date')
          const slots = new Map()
          for (const { start_time, end_time } of data) slots.set(start_time, { start_time, end_time })
          return reply({ slots: Array.from(slots.values()) })
        }
        let owner = actor
        if (admin) {
          const { data } = await db
            .from('customers')
            .select('profile:profiles(user_id)')
            .eq('id', b.customer_id)
            .eq('business_id', org)
            .single()
          if (!data?.profile) return invalid('Choose a customer')
          owner = (data.profile as unknown as { user_id: string }).user_id
        }
        return transaction('request_visit', {
          actor: owner,
          service: b.service_id,
          day_requested: b.booking_date,
          slot: b.start_time,
          location_text: b.address,
          details: b.notes || null,
        })
      }
      if (['assign-worker', 'complete-booking', 'update-job-status'].includes(operation)) {
        const { data: job } = await db
          .from('bookings')
          .select('id,customer_id,status,total_amount')
          .eq('id', b.booking_id)
          .eq('business_id', org)
          .maybeSingle()
        if (!job) return denied()
        const args = { p_booking_id: job.id, p_user_id: actor }
        if (operation === 'assign-worker')
          return admin
            ? transaction('assign_worker_to_booking', { ...args, p_worker_id: b.worker_id })
            : denied()
        if (operation === 'update-job-status' && b.status === 'cancelled') {
          if (!admin && !customer) return denied()
          const { data, error } = await root
            .from('bookings')
            .update({ status: 'cancelled', updated_at: new Date().toISOString() })
            .eq('business_id', org)
            .eq('id', job.id)
            .in('status', ['pending', 'assigned'])
            .select('id')
            .maybeSingle()
          return error || !data
            ? invalid('Only pending or assigned visits can be cancelled')
            : reply({ success: true })
        }
        if (!worker) return denied()
        if (operation === 'complete-booking')
          return transaction('complete_booking_transaction', {
            ...args,
            p_inventory_deductions: [],
            p_service_price: job.total_amount,
            p_customer_id: job.customer_id,
          })
        if (b.status !== 'in_progress') return invalid('Invalid status')
        return transaction('start_job', args)
      }
      if (!admin) return denied()
      if (operation === 'create-worker') {
        if (
          !b.full_name?.trim() ||
          !b.email?.trim() ||
          typeof b.password !== 'string' ||
          b.password.length < 12
        )
          return invalid('Enter a name, email and a password of at least 12 characters')
        const { data, error } = await root.auth.admin.createUser({
          email: b.email.trim(),
          password: b.password,
          email_confirm: true,
          user_metadata: { full_name: b.full_name.trim() },
          app_metadata: {
            homeops_worker: {
              business_id: org,
              phone: b.phone || null,
              rating: b.rating ?? 0,
              skills: Array.isArray(b.skills) ? b.skills : [],
              status: b.status || 'available',
              bio: b.bio || null,
            },
          },
        })
        if (error) return invalid(error.message)
        return reply({ success: true, id: data.user.id }, 201)
      }
      const payment = { p_payment_method: b.payment_method, p_user_id: actor, p_notes: b.notes || null }
      if (operation === 'create-sale') {
        if (
          !Array.isArray(b.items) ||
          !b.items.length ||
          b.items.some(
            (i: { quantity: number; unit_price: number }) => !(i.quantity > 0 && i.unit_price >= 0),
          )
        )
          return invalid('Select a product and check its quantity and price')
        if (b.customer_id && !(await belongs(db, 'customers', b.customer_id, org))) return denied()
        return transaction('create_sale_transaction', {
          ...payment,
          p_business_id: org,
          p_customer_id: b.customer_id || null,
          p_sale_items: b.items,
          p_payment_reference: b.payment_reference || null,
        })
      }
      if (!money(b.amount)) return invalid('Enter a positive amount with up to two decimal places')
      if (operation === 'record-payment') {
        if (!(await belongs(db, 'invoices', b.invoice_id, org))) return denied()
        return transaction('record_payment_transaction', {
          ...payment,
          p_invoice_id: b.invoice_id,
          p_amount: b.amount,
          p_payment_reference: b.payment_reference || null,
        })
      }
      if (b.group_id && !(await belongs(db, 'expense_groups', b.group_id, org))) return denied()
      if (operation === 'settle-wallet') {
        if (!b.group_id) return invalid('Select a wallet')
        return transaction('settle_wallet_transaction', {
          ...payment,
          p_group_id: b.group_id,
          p_amount: b.amount,
          p_from_user_id: b.from_user_id,
          p_to_user_id: b.to_user_id,
          p_reference: b.reference || null,
        })
      }
      if (operation === 'create-expense') {
        if (!(await belongs(db, 'expense_categories', b.category_id, org))) return denied()
        const { data: members } = b.group_id
          ? await db.from('expense_group_members').select('user_id').eq('group_id', b.group_id)
          : await db
              .from('business_members')
              .select('user_id')
              .eq('business_id', org)
              .in('role', ['business_admin', 'worker'])
        const ids = new Set(members?.map((m) => m.user_id))
        if (
          !ids.has(b.payer_id) ||
          !Array.isArray(b.splits) ||
          !b.splits.length ||
          b.splits.some((s: { user_id: string; amount: number }) => !ids.has(s.user_id) || !(s.amount >= 0))
        )
          return invalid('Choose the payer and participants from the wallet or team')
        if (new Set(b.splits.map((s: { user_id: string }) => s.user_id)).size !== b.splits.length)
          return invalid('Choose each participant only once')
        return transaction('create_expense_transaction', {
          p_business_id: org,
          p_group_id: b.group_id || null,
          p_category_id: b.category_id,
          p_payer_id: b.payer_id,
          p_amount: b.amount,
          p_description: b.description || '',
          p_expense_date: b.expense_date,
          p_split_type: b.split_type,
          p_splits: b.splits,
          p_inventory_item_id: null,
          p_user_id: actor,
        })
      }
      return invalid('Unknown operation', 404)
    } catch {
      return invalid('The request could not be completed. Please try again.', 500)
    }
  })
}

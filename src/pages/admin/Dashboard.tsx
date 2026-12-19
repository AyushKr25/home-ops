import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/Table'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { formatCurrency, formatTime } from '@/lib/utils'
import { format } from 'date-fns'
import {
  AlertTriangle,
  Briefcase,
  Calendar,
  CheckCircle,
  CheckSquare,
  CreditCard,
  DollarSign,
  FileText,
  Package,
  Receipt,
  ShoppingBag,
  TrendingUp,
  Users,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

interface DashboardMetrics {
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

interface RecentBooking {
  id: string
  booking_date: string
  start_time: string
  status: string
  total_amount: number
  service: { name: string }
  customer: { profile: { full_name: string } }
}

interface RecentSale {
  id: string
  sale_date: string
  total: number
  payment_method: string
  customer: { profile: { full_name: string } } | null
}

interface LowStockItem {
  id: string
  name: string
  current_stock: number
  reorder_level: number
  unit: string
}

export function AdminDashboard() {
  const { business } = useAuth()
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null)
  const [recentBookings, setRecentBookings] = useState<RecentBooking[]>([])
  const [recentSales, setRecentSales] = useState<RecentSale[]>([])
  const [lowStockItems, setLowStockItems] = useState<LowStockItem[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!business) return
    fetchDashboardData()
  }, [business])

  const fetchDashboardData = async () => {
    if (!business) return

    try {
      const today = new Date().toISOString().split('T')[0]
      const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]

      const [
        totalBookingsRes,
        todaysBookingsRes,
        completedBookingsRes,
        revenueRes,
        todaysSalesRes,
        weeklySalesRes,
        outstandingPaymentsRes,
        overdueInvoicesRes,
        lowStockRes,
        outOfStockRes,
        availableWorkersRes,
        pendingTasksRes,
        overdueTasksRes,
        businessExpensesRes,
        recentBookingsRes,
        recentSalesRes,
        lowStockItemsRes,
      ] = await Promise.all([
        supabase.from('bookings').select('*', { count: 'exact', head: true }).eq('business_id', business.id),
        supabase
          .from('bookings')
          .select('*', { count: 'exact', head: true })
          .eq('business_id', business.id)
          .eq('booking_date', today),
        supabase
          .from('bookings')
          .select('*', { count: 'exact', head: true })
          .eq('business_id', business.id)
          .eq('status', 'completed'),
        supabase
          .from('bookings')
          .select('total_amount')
          .eq('business_id', business.id)
          .eq('status', 'completed'),
        supabase
          .from('sales')
          .select('total')
          .eq('business_id', business.id)
          .gte('sale_date', new Date(new Date().setHours(0, 0, 0, 0)).toISOString())
          .lt('sale_date', new Date(new Date().setHours(24, 0, 0, 0)).toISOString()),
        supabase.from('sales').select('total').eq('business_id', business.id).gte('sale_date', weekAgo),
        supabase
          .from('invoices')
          .select('remaining_amount')
          .eq('business_id', business.id)
          .in('status', ['pending', 'partial']),
        supabase
          .from('invoices')
          .select('remaining_amount')
          .eq('business_id', business.id)
          .eq('status', 'overdue'),
        supabase
          .from('inventory_items')
          .select('current_stock, reorder_level')
          .eq('business_id', business.id)
          .eq('is_active', true),
        supabase
          .from('inventory_items')
          .select('*', { count: 'exact', head: true })
          .eq('business_id', business.id)
          .eq('is_active', true)
          .lte('current_stock', 0),
        supabase
          .from('workers')
          .select('*', { count: 'exact', head: true })
          .eq('business_id', business.id)
          .eq('is_active', true)
          .eq('status', 'available'),
        supabase
          .from('tasks')
          .select('*', { count: 'exact', head: true })
          .eq('business_id', business.id)
          .in('status', ['todo', 'in_progress']),
        supabase
          .from('tasks')
          .select('*', { count: 'exact', head: true })
          .eq('business_id', business.id)
          .eq('status', 'todo')
          .lt('due_date', new Date().toISOString()),
        supabase
          .from('expenses')
          .select('amount')
          .eq('business_id', business.id)
          .gte('expense_date', new Date(new Date().setDate(1)).toISOString().split('T')[0]),
        supabase
          .from('bookings')
          .select(
            `
          id, booking_date, start_time, status, total_amount,
          service:services(name),
          customer:customers(profile:profiles(full_name))
        `,
          )
          .eq('business_id', business.id)
          .order('booking_date', { ascending: false })
          .order('start_time', { ascending: false })
          .limit(5),
        supabase
          .from('sales')
          .select(
            `
          id, sale_date, total, payment_method,
          customer:customers(profile:profiles(full_name))
        `,
          )
          .eq('business_id', business.id)
          .order('sale_date', { ascending: false })
          .limit(5),
        supabase
          .from('inventory_items')
          .select('id, name, current_stock, reorder_level, unit')
          .eq('business_id', business.id)
          .eq('is_active', true)
          .gt('current_stock', 0)
          .limit(50),
      ])

      const totalRevenue = revenueRes.data?.reduce((sum, b) => sum + Number(b.total_amount), 0) || 0
      const todaysSalesTotal = todaysSalesRes.data?.reduce((sum, s) => sum + Number(s.total), 0) || 0
      const weeklySalesTotal = weeklySalesRes.data?.reduce((sum, s) => sum + Number(s.total), 0) || 0
      const outstandingTotal =
        outstandingPaymentsRes.data?.reduce((sum, i) => sum + Number(i.remaining_amount), 0) || 0
      const overdueTotal =
        overdueInvoicesRes.data?.reduce((sum, i) => sum + Number(i.remaining_amount), 0) || 0
      const expensesTotal = businessExpensesRes.data?.reduce((sum, e) => sum + Number(e.amount), 0) || 0

      // PostgREST can't compare two columns in a filter, so low stock is computed here
      const stockRows = lowStockRes.data || []
      const lowStockCount = stockRows.filter(
        (item: any) =>
          Number(item.current_stock) > 0 && Number(item.current_stock) <= Number(item.reorder_level),
      ).length

      setMetrics({
        total_bookings: totalBookingsRes.count || 0,
        todays_bookings: todaysBookingsRes.count || 0,
        completed_bookings: completedBookingsRes.count || 0,
        revenue: totalRevenue,
        todays_sales: todaysSalesTotal,
        weekly_sales: weeklySalesTotal,
        outstanding_payments: outstandingTotal,
        overdue_invoices: overdueTotal,
        low_stock_items: lowStockCount,
        out_of_stock_items: outOfStockRes.count || 0,
        available_workers: availableWorkersRes.count || 0,
        pending_tasks: pendingTasksRes.count || 0,
        overdue_tasks: overdueTasksRes.count || 0,
        business_expenses: expensesTotal,
      })

      setRecentBookings((recentBookingsRes.data || []) as unknown as RecentBooking[])
      setRecentSales((recentSalesRes.data || []) as unknown as RecentSale[])
      setLowStockItems(
        (lowStockItemsRes.data || [])
          .filter((item: any) => Number(item.current_stock) <= Number(item.reorder_level))
          .slice(0, 10),
      )
    } catch (error) {
      toast.error((error as Error).message || 'Unable to save changes')
      console.error('Dashboard fetch error:', error)
    } finally {
      setLoading(false)
    }
  }

  const statCards = [
    {
      label: 'Total Bookings',
      value: metrics?.total_bookings || 0,
      icon: Calendar,
      color: 'text-blue-600',
      bg: 'bg-blue-100',
    },
    {
      label: "Today's Bookings",
      value: metrics?.todays_bookings || 0,
      icon: Calendar,
      color: 'text-green-600',
      bg: 'bg-green-100',
    },
    {
      label: 'Completed',
      value: metrics?.completed_bookings || 0,
      icon: CheckCircle,
      color: 'text-emerald-600',
      bg: 'bg-emerald-100',
    },
    {
      label: 'Service revenue',
      value: formatCurrency(metrics?.revenue || 0),
      icon: DollarSign,
      color: 'text-yellow-600',
      bg: 'bg-yellow-100',
      isCurrency: true,
    },
    {
      label: "Today's Sales",
      value: formatCurrency(metrics?.todays_sales || 0),
      icon: ShoppingBag,
      color: 'text-purple-600',
      bg: 'bg-purple-100',
      isCurrency: true,
    },
    {
      label: 'Weekly Sales',
      value: formatCurrency(metrics?.weekly_sales || 0),
      icon: TrendingUp,
      color: 'text-indigo-600',
      bg: 'bg-indigo-100',
      isCurrency: true,
    },
    {
      label: 'Outstanding',
      value: formatCurrency(metrics?.outstanding_payments || 0),
      icon: CreditCard,
      color: 'text-orange-600',
      bg: 'bg-orange-100',
      isCurrency: true,
    },
    {
      label: 'Overdue Invoices',
      value: formatCurrency(metrics?.overdue_invoices || 0),
      icon: AlertTriangle,
      color: 'text-red-600',
      bg: 'bg-red-100',
      isCurrency: true,
    },
    {
      label: 'Low Stock',
      value: metrics?.low_stock_items || 0,
      icon: Package,
      color: 'text-amber-600',
      bg: 'bg-amber-100',
    },
    {
      label: 'Out of Stock',
      value: metrics?.out_of_stock_items || 0,
      icon: Package,
      color: 'text-red-600',
      bg: 'bg-red-100',
    },
    {
      label: 'Available Workers',
      value: metrics?.available_workers || 0,
      icon: Users,
      color: 'text-cyan-600',
      bg: 'bg-cyan-100',
    },
    {
      label: 'Pending Tasks',
      value: metrics?.pending_tasks || 0,
      icon: CheckSquare,
      color: 'text-violet-600',
      bg: 'bg-violet-100',
    },
  ]

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="h-24 animate-pulse bg-gray-100" />
            </Card>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardContent className="h-64 animate-pulse bg-gray-100" />
          </Card>
          <Card>
            <CardContent className="h-64 animate-pulse bg-gray-100" />
          </Card>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Operations overview</h1>
          <p className="text-gray-500">
            {new Intl.DateTimeFormat('en-IN', { dateStyle: 'full' }).format(new Date())}
          </p>
        </div>
        <Button variant="outline" onClick={() => fetchDashboardData()}>
          Refresh
        </Button>
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <div className="relative bg-primary-900 text-white rounded-2xl overflow-hidden">
          <img className="w-full h-36 object-cover object-[center_62%]" src="/arrival.webp" alt="" />
          <div className="p-5">
            <div className="text-sm text-primary-100">Visits today</div>
            <div className="flex items-end justify-between">
              <span className="text-4xl">{metrics?.todays_bookings || 0}</span>
              <a href="/admin/bookings" className="text-sm underline underline-offset-4">
                Open bookings
              </a>
            </div>
          </div>
        </div>
        <div className="lg:col-span-2 rounded-2xl border bg-white grid grid-cols-2 sm:grid-cols-3 overflow-hidden">
          {[statCards[3], statCards[6], statCards[5], statCards[10], statCards[11], statCards[8]].map(
            (stat) => (
              <div
                key={stat.label}
                className="p-5 flex flex-col justify-center border-b border-r border-gray-100"
              >
                <p className="text-sm text-gray-500">{stat.label}</p>
                <p className="text-2xl font-semibold mt-2">{stat.value}</p>
              </div>
            ),
          )}
        </div>
      </div>
      <details className="border rounded-xl p-4 bg-white">
        <summary className="cursor-pointer text-sm font-medium">More totals</summary>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mt-4">
          {[0, 2, 4, 7, 9].map((i) => (
            <div key={i} className="text-sm text-gray-500">
              {statCards[i].label}
              <div className="text-xl text-gray-900">{statCards[i].value}</div>
            </div>
          ))}
        </div>
      </details>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">Recent Bookings</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Service</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Date & Time</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentBookings.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-gray-500 py-8">
                      No recent bookings
                    </TableCell>
                  </TableRow>
                ) : (
                  recentBookings.map((booking) => (
                    <TableRow key={booking.id}>
                      <TableCell className="font-medium">{booking.service?.name}</TableCell>
                      <TableCell>{booking.customer?.profile?.full_name}</TableCell>
                      <TableCell>
                        <div className="text-sm">{format(new Date(booking.booking_date), 'MMM d, yyyy')}</div>
                        <div className="text-xs text-gray-500">{formatTime(booking.start_time)}</div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={getStatusVariant(booking.status)}>
                          {booking.status.replace('_', ' ')}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-medium">{formatCurrency(booking.total_amount)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">Recent Sales</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Customer</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Payment Method</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentSales.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-gray-500 py-8">
                      No recent sales
                    </TableCell>
                  </TableRow>
                ) : (
                  recentSales.map((sale) => (
                    <TableRow key={sale.id}>
                      <TableCell>{sale.customer?.profile?.full_name || 'Walk-in'}</TableCell>
                      <TableCell>{format(new Date(sale.sale_date), 'MMM d, yyyy')}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{sale.payment_method.toUpperCase()}</Badge>
                      </TableCell>
                      <TableCell className="text-right font-medium">{formatCurrency(sale.total)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">Low Stock Alerts</CardTitle>
          </CardHeader>
          <CardContent>
            {lowStockItems.length === 0 ? (
              <p className="text-gray-500 text-center py-8">All items well stocked!</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Item</TableHead>
                    <TableHead>Current Stock</TableHead>
                    <TableHead>Reorder Level</TableHead>
                    <TableHead>Unit</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lowStockItems.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-medium">{item.name}</TableCell>
                      <TableCell>
                        <Badge variant="warning">
                          {item.current_stock} {item.unit}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {item.reorder_level} {item.unit}
                      </TableCell>
                      <TableCell>{item.unit}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">Quick Actions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-3">
              <Button
                variant="outline"
                className="h-20 flex flex-col gap-1"
                onClick={() => (window.location.href = '/admin/bookings')}
              >
                <Calendar className="h-6 w-6 mx-auto" />
                <span className="text-sm">New Booking</span>
              </Button>
              <Button
                variant="outline"
                className="h-20 flex flex-col gap-1"
                onClick={() => (window.location.href = '/admin/inventory')}
              >
                <Package className="h-6 w-6 mx-auto" />
                <span className="text-sm">Manage Inventory</span>
              </Button>
              <Button
                variant="outline"
                className="h-20 flex flex-col gap-1"
                onClick={() => (window.location.href = '/admin/invoices')}
              >
                <FileText className="h-6 w-6 mx-auto" />
                <span className="text-sm">View Invoices</span>
              </Button>
              <Button
                variant="outline"
                className="h-20 flex flex-col gap-1"
                onClick={() => (window.location.href = '/admin/tasks')}
              >
                <CheckSquare className="h-6 w-6 mx-auto" />
                <span className="text-sm">Create Task</span>
              </Button>
              <Button
                variant="outline"
                className="h-20 flex flex-col gap-1"
                onClick={() => (window.location.href = '/admin/workers')}
              >
                <Users className="h-6 w-6 mx-auto" />
                <span className="text-sm">Manage Workers</span>
              </Button>
              <Button
                variant="outline"
                className="h-20 flex flex-col gap-1"
                onClick={() => (window.location.href = '/admin/expenses')}
              >
                <Receipt className="h-6 w-6 mx-auto" />
                <span className="text-sm">Record Expense</span>
              </Button>
              <Button
                variant="primary"
                className="h-20 flex flex-col gap-1 col-span-2"
                onClick={() => (window.location.href = '/admin/ai-assistant')}
              >
                <Briefcase className="h-6 w-6 mx-auto" />
                <span className="text-sm">Ask AI Assistant</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function getStatusVariant(status: string) {
  switch (status) {
    case 'completed':
      return 'success'
    case 'in_progress':
      return 'info'
    case 'assigned':
      return 'info'
    case 'pending':
      return 'warning'
    case 'cancelled':
      return 'danger'
    default:
      return 'default'
  }
}

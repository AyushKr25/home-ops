import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Select } from '@/components/ui/Select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/Table'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { formatCurrency, formatDate } from '@/lib/utils'
import { Calendar, DollarSign, TrendingUp } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

interface AnalyticsData {
  revenue: Array<{ date: string; revenue: number }>
  bookings: Array<{ date: string; count: number }>
  topServices: Array<{ service_name: string; bookings: number; revenue: number }>
  topProducts: Array<{ product_name: string; sold: number; revenue: number }>
  inventoryConsumption: Array<{ item_name: string; consumed: number }>
  expenseTrend: Array<{ date: string; amount: number }>
  paymentStatus: { pending: number; partial: number; paid: number; overdue: number }
}

export function AdminAnalytics() {
  const { business } = useAuth()
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [dateRange, setDateRange] = useState('30')

  useEffect(() => {
    if (!business) return
    fetchAnalytics()
  }, [business, dateRange])

  const fetchAnalytics = async () => {
    if (!business) return
    setLoading(true)
    try {
      const daysAgo = new Date(Date.now() - parseInt(dateRange) * 24 * 60 * 60 * 1000)
        .toISOString()
        .split('T')[0]

      const [completedBookings, sales, expenses, invoices] = await Promise.all([
        supabase
          .from('bookings')
          .select('total_amount, booking_date, service:services(name)')
          .eq('business_id', business.id)
          .eq('status', 'completed')
          .gte('booking_date', daysAgo),
        supabase
          .from('sales')
          .select('total, sale_date, sale_items(*, product:products(name))')
          .eq('business_id', business.id)
          .gte('sale_date', daysAgo),
        supabase
          .from('expenses')
          .select('amount, expense_date, expense_categories(name)')
          .eq('business_id', business.id)
          .gte('expense_date', daysAgo),
        supabase.from('invoices').select('status, remaining_amount').eq('business_id', business.id),
      ])

      // Process revenue by date
      const revenueMap = new Map<string, number>()
      const bookingsMap = new Map<string, number>()

      completedBookings.data?.forEach((b) => {
        const date = b.booking_date
        revenueMap.set(date, (revenueMap.get(date) || 0) + Number(b.total_amount))
        bookingsMap.set(date, (bookingsMap.get(date) || 0) + 1)
      })

      sales.data?.forEach((s) => {
        const date = s.sale_date.split('T')[0]
        revenueMap.set(date, (revenueMap.get(date) || 0) + Number(s.total))
      })

      const revenue = Array.from(revenueMap.entries())
        .map(([date, revenue]) => ({ date, revenue }))
        .sort((a, b) => a.date.localeCompare(b.date))
      const bookings = Array.from(bookingsMap.entries())
        .map(([date, count]) => ({ date, count }))
        .sort((a, b) => a.date.localeCompare(b.date))

      // Top services
      const serviceStats = new Map<string, { bookings: number; revenue: number }>()
      completedBookings.data?.forEach((b) => {
        const name = (Array.isArray(b.service) ? b.service[0] : b.service)?.name || 'Unknown'
        const existing = serviceStats.get(name) || { bookings: 0, revenue: 0 }
        existing.bookings++
        existing.revenue += Number(b.total_amount)
        serviceStats.set(name, existing)
      })
      const topServices = Array.from(serviceStats.entries())
        .map(([service_name, data]) => ({ service_name, ...data }))
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 10)

      // Top products
      const productStats = new Map<string, { sold: number; revenue: number }>()
      sales.data?.forEach((s) => {
        s.sale_items?.forEach((item: any) => {
          const name = item.product?.name || 'Unknown'
          const existing = productStats.get(name) || { sold: 0, revenue: 0 }
          existing.sold += Number(item.quantity)
          existing.revenue += Number(item.total)
          productStats.set(name, existing)
        })
      })
      const topProducts = Array.from(productStats.entries())
        .map(([product_name, data]) => ({ product_name, ...data }))
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 10)

      // Inventory consumption
      const consumptionStats = new Map<string, number>()
      completedBookings.data?.forEach((b) => {
        // This would need inventory_usage join in real implementation
      })
      const inventoryConsumption = Array.from(consumptionStats.entries())
        .map(([item_name, consumed]) => ({ item_name, consumed }))
        .sort((a, b) => b.consumed - a.consumed)
        .slice(0, 10)

      // Expense trend
      const expenseMap = new Map<string, number>()
      expenses.data?.forEach((e) => {
        const date = e.expense_date
        expenseMap.set(date, (expenseMap.get(date) || 0) + Number(e.amount))
      })
      const expenseTrend = Array.from(expenseMap.entries())
        .map(([date, amount]) => ({ date, amount }))
        .sort((a, b) => a.date.localeCompare(b.date))

      // Payment status
      const paymentStatus = invoices.data?.reduce(
        (acc: any, inv) => {
          acc[inv.status] = (acc[inv.status] || 0) + 1
          return acc
        },
        { pending: 0, partial: 0, paid: 0, overdue: 0 },
      ) || { pending: 0, partial: 0, paid: 0, overdue: 0 }

      setAnalytics({
        revenue,
        bookings,
        topServices,
        topProducts,
        inventoryConsumption,
        expenseTrend,
        paymentStatus,
      })
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Fetch analytics error:', error)
    } finally {
      setLoading(false)
    }
  }

  const totalRevenue = analytics?.revenue.reduce((sum, r) => sum + r.revenue, 0) || 0
  const totalBookings = analytics?.bookings.reduce((sum, b) => sum + b.count, 0) || 0
  const totalExpenses = analytics?.expenseTrend.reduce((sum, e) => sum + e.amount, 0) || 0

  if (loading)
    return (
      <div className="space-y-6">
        <Card>
          <CardContent className="h-64 flex items-center justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-3 border-primary-600 border-t-transparent" />
          </CardContent>
        </Card>
      </div>
    )

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Analytics</h1>
          <p className="text-gray-500">Business performance insights</p>
        </div>
        <Select
          value={dateRange}
          onChange={(e) => setDateRange(e.target.value)}
          options={[
            { value: '7', label: 'Last 7 Days' },
            { value: '30', label: 'Last 30 Days' },
            { value: '90', label: 'Last 90 Days' },
          ]}
          className="w-48"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Total Revenue</p>
                <p className="text-2xl font-bold text-gray-900">{formatCurrency(totalRevenue)}</p>
              </div>
              <DollarSign className="h-8 w-8 text-primary-600" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Completed Bookings</p>
                <p className="text-2xl font-bold text-gray-900">{totalBookings}</p>
              </div>
              <Calendar className="h-8 w-8 text-green-600" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Total Expenses</p>
                <p className="text-2xl font-bold text-gray-900">{formatCurrency(totalExpenses)}</p>
              </div>
              <TrendingUp className="h-8 w-8 text-red-600" />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Top Services</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Service</TableHead>
                  <TableHead>Bookings</TableHead>
                  <TableHead>Revenue</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {analytics?.topServices.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center text-gray-500 py-8">
                      No data
                    </TableCell>
                  </TableRow>
                ) : (
                  analytics!.topServices.map((s, i) => (
                    <TableRow key={s.service_name}>
                      <TableCell className="font-medium">
                        {i + 1}. {s.service_name}
                      </TableCell>
                      <TableCell>{s.bookings}</TableCell>
                      <TableCell className="font-medium">{formatCurrency(s.revenue)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top Products</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>Units Sold</TableHead>
                  <TableHead>Revenue</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {analytics?.topProducts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center text-gray-500 py-8">
                      No data
                    </TableCell>
                  </TableRow>
                ) : (
                  analytics!.topProducts.map((p, i) => (
                    <TableRow key={p.product_name}>
                      <TableCell className="font-medium">
                        {i + 1}. {p.product_name}
                      </TableCell>
                      <TableCell>{p.sold}</TableCell>
                      <TableCell className="font-medium">{formatCurrency(p.revenue)}</TableCell>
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
            <CardTitle>Payment Status</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-4 gap-4">
              <div className="text-center p-4 bg-yellow-50 rounded-lg">
                <p className="text-2xl font-bold text-yellow-700">{analytics?.paymentStatus.pending || 0}</p>
                <p className="text-sm text-yellow-600">Pending</p>
              </div>
              <div className="text-center p-4 bg-blue-50 rounded-lg">
                <p className="text-2xl font-bold text-blue-700">{analytics?.paymentStatus.partial || 0}</p>
                <p className="text-sm text-blue-600">Partial</p>
              </div>
              <div className="text-center p-4 bg-green-50 rounded-lg">
                <p className="text-2xl font-bold text-green-700">{analytics?.paymentStatus.paid || 0}</p>
                <p className="text-sm text-green-600">Paid</p>
              </div>
              <div className="text-center p-4 bg-red-50 rounded-lg">
                <p className="text-2xl font-bold text-red-700">{analytics?.paymentStatus.overdue || 0}</p>
                <p className="text-sm text-red-600">Overdue</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Expense Trend</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {analytics?.expenseTrend.slice(-10).map((e) => (
                  <TableRow key={e.date}>
                    <TableCell>{formatDate(e.date)}</TableCell>
                    <TableCell className="font-medium">{formatCurrency(e.amount)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

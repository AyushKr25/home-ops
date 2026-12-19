import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { formatCurrency, formatDate, formatTime, getStatusBadgeClass } from '@/lib/utils'
import { Calendar, DollarSign, FileText, MapPin, Package } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'

interface Booking {
  id: string
  booking_date: string
  start_time: string
  end_time: string
  status: string
  address: string
  total_amount: number
  service: { name: string; duration_minutes: number }
}

interface Invoice {
  id: string
  invoice_number: string
  total: number
  paid_amount: number
  remaining_amount: number
  status: string
  due_date: string
}

export function CustomerDashboard() {
  const { business, membership } = useAuth()
  const [upcomingBooking, setUpcomingBooking] = useState<Booking | null>(null)
  const [recentBookings, setRecentBookings] = useState<Booking[]>([])
  const [outstandingInvoices, setOutstandingInvoices] = useState<Invoice[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!business || !membership) return
    fetchDashboardData()
  }, [business, membership])

  const fetchDashboardData = async () => {
    if (!business || !membership) return
    try {
      const { data: customer } = await supabase
        .from('customers')
        .select('id')
        .eq('profile_id', membership.profile_id)
        .single()
      if (!customer) return

      const today = new Date().toISOString().split('T')[0]

      const [bookingsRes, invoicesRes] = await Promise.all([
        supabase
          .from('bookings')
          .select(
            `
          *,
          service:services(name, duration_minutes)
        `,
          )
          .eq('customer_id', customer.id)
          .eq('business_id', business.id)
          .order('booking_date', { ascending: false }),
        supabase
          .from('invoices')
          .select('*')
          .eq('customer_id', customer.id)
          .eq('business_id', business.id)
          .in('status', ['pending', 'partial', 'overdue'])
          .order('due_date'),
      ])

      const bookings = bookingsRes.data || []
      const upcoming = bookings
        .slice()
        .sort((a, b) => (a.booking_date + a.start_time).localeCompare(b.booking_date + b.start_time))
        .find((b) => b.booking_date >= today && ['pending', 'assigned', 'in_progress'].includes(b.status))
      const recent = bookings.slice(0, 5)

      setUpcomingBooking(upcoming || null)
      setRecentBookings(recent)
      setOutstandingInvoices(invoicesRes.data || [])
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Customer dashboard error:', error)
    } finally {
      setLoading(false)
    }
  }

  const getStatusBadge = (status: string) => (
    <Badge className={getStatusBadgeClass(status)}>{status.replace('_', ' ')}</Badge>
  )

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
      <section className="grid sm:grid-cols-2 rounded-2xl overflow-hidden border bg-white">
        <div className="p-7 self-center">
          <h1 className="display-title">Home visits</h1>
          <p className="text-sm text-gray-600 mt-2 mb-5">Choose a service and find an available time.</p>
          <Link
            to="/customer/services"
            className="inline-block rounded-lg bg-primary-600 text-white px-5 py-3 text-sm"
          >
            Book a service
          </Link>
        </div>
        <img
          className="h-48 w-full object-cover object-[center_63%] max-sm:order-first"
          alt=""
          src="/arrival.webp"
        />
      </section>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Upcoming Booking</p>
                <p className="text-2xl font-bold text-gray-900">{upcomingBooking ? '1' : '0'}</p>
              </div>
              <Calendar className="h-8 w-8 text-blue-600" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Outstanding Invoices</p>
                <p className="text-2xl font-bold text-gray-900">{outstandingInvoices.length}</p>
              </div>
              <FileText className="h-8 w-8 text-orange-600" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Total Due</p>
                <p className="text-2xl font-bold text-gray-900">
                  {formatCurrency(
                    outstandingInvoices.reduce((sum, i) => sum + Number(i.remaining_amount), 0),
                  )}
                </p>
              </div>
              <DollarSign className="h-8 w-8 text-red-600" />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardContent className="p-4">
            <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Calendar className="h-5 w-5" /> Next Booking
            </h3>
            {upcomingBooking ? (
              <div className="p-4 border rounded-lg bg-gray-50">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-primary-100 rounded-lg">
                      <Package className="h-5 w-5 text-primary-600" />
                    </div>
                    <div>
                      <p className="font-medium">{upcomingBooking.service.name}</p>
                      <p className="text-sm text-gray-500">{upcomingBooking.service.duration_minutes} min</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-medium">{formatDate(upcomingBooking.booking_date)}</div>
                    <div className="text-sm text-gray-500">
                      {formatTime(upcomingBooking.start_time)} - {formatTime(upcomingBooking.end_time)}
                    </div>
                    {getStatusBadge(upcomingBooking.status)}
                  </div>
                </div>
                <div className="mt-2 text-sm text-gray-600">
                  <MapPin className="h-4 w-4 inline mr-1" /> {upcomingBooking.address}
                </div>
                <div className="mt-3 flex gap-2">
                  <Link to={`/customer/bookings/${upcomingBooking.id}`}>
                    <Button variant="outline" className="w-full">
                      <FileText className="h-4 w-4 mr-1" /> View Details
                    </Button>
                  </Link>
                </div>
              </div>
            ) : (
              <div className="text-center py-8 text-gray-500">
                No upcoming bookings
                <Link to="/customer/services" className="block mt-2 text-primary-600 hover:underline">
                  Book a service
                </Link>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <FileText className="h-5 w-5" /> Outstanding Invoices
            </h3>
            {outstandingInvoices.length === 0 ? (
              <div className="text-center py-8 text-gray-500">No outstanding invoices.</div>
            ) : (
              <div className="space-y-3">
                {outstandingInvoices.map((invoice) => (
                  <Link key={invoice.id} to={`/customer/invoices/${invoice.id}`}>
                    <div className="p-4 border rounded-lg hover:bg-gray-50 transition-colors">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium">{invoice.invoice_number}</p>
                          <p className="text-sm text-gray-500">Due: {formatDate(invoice.due_date)}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-medium text-gray-900">
                            {formatCurrency(invoice.remaining_amount)}
                          </p>
                          <Badge className={getStatusBadgeClass(invoice.status)}>{invoice.status}</Badge>
                        </div>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-4">
          <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Package className="h-5 w-5" /> Recent Bookings
          </h3>
          {recentBookings.length === 0 ? (
            <div className="text-center py-8 text-gray-500">No recent bookings</div>
          ) : (
            <div className="space-y-2">
              {recentBookings.map((booking) => (
                <Link key={booking.id} to={`/customer/bookings/${booking.id}`}>
                  <div className="p-3 border rounded-lg hover:bg-gray-50 transition-colors flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-primary-100 rounded-lg">
                        <Package className="h-5 w-5 text-primary-600" />
                      </div>
                      <div>
                        <p className="font-medium">{booking.service.name}</p>
                        <p className="text-sm text-gray-500">
                          {formatDate(booking.booking_date)} at {formatTime(booking.start_time)}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      {getStatusBadge(booking.status)}
                      <p className="text-sm font-medium text-gray-900">
                        {formatCurrency(booking.total_amount)}
                      </p>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Select } from '@/components/ui/Select'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { formatCurrency, formatDate, formatTime, getStatusBadgeClass } from '@/lib/utils'
import { Calendar, Clock, MapPin, Package } from 'lucide-react'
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
  notes: string | null
  total_amount: number
  service: { name: string; duration_minutes: number }
  invoice: { id: string; invoice_number: string } | null
}

export function CustomerBookings() {
  const { business, membership } = useAuth()
  const [bookings, setBookings] = useState<Booking[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState<string>('all')

  useEffect(() => {
    if (!business || !membership) return
    fetchBookings()
  }, [business, membership, statusFilter])

  const fetchBookings = async () => {
    if (!business || !membership) return
    setLoading(true)
    try {
      const { data: customer } = await supabase
        .from('customers')
        .select('id')
        .eq('profile_id', membership.profile_id)
        .single()
      if (!customer) return

      let query = supabase
        .from('bookings')
        .select(
          `
        *,
        service:services(name, duration_minutes),
        invoice:invoices(id, invoice_number)
      `,
        )
        .eq('customer_id', customer.id)
        .eq('business_id', business.id)
        .order('booking_date', { ascending: false })

      if (statusFilter !== 'all') query = query.eq('status', statusFilter)

      const { data, error } = await query
      if (error) throw error
      setBookings(
        (data || []).map((row) => ({
          ...row,
          invoice: Array.isArray(row.invoice) ? row.invoice[0] : row.invoice,
        })),
      )
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Fetch bookings error:', error)
    } finally {
      setLoading(false)
    }
  }

  const getStatusBadge = (status: string) => (
    <Badge className={getStatusBadgeClass(status)}>{status.replace('_', ' ')}</Badge>
  )

  if (loading)
    return (
      <Card>
        <CardContent className="h-64 flex items-center justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-3 border-primary-600 border-t-transparent" />
        </CardContent>
      </Card>
    )

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">My Bookings</h1>
          <p className="text-gray-500">View your booking history</p>
        </div>
        <Link to="/customer/services">
          <Button>
            <Package className="h-4 w-4 mr-2" /> Book New Service
          </Button>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filter</CardTitle>
        </CardHeader>
        <CardContent>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All' },
              { value: 'pending', label: 'Pending' },
              { value: 'assigned', label: 'Assigned' },
              { value: 'in_progress', label: 'In Progress' },
              { value: 'completed', label: 'Completed' },
              { value: 'cancelled', label: 'Cancelled' },
            ]}
            className="w-48"
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          {bookings.length === 0 ? (
            <div className="text-center py-12">
              <Package className="h-12 w-12 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-500">No bookings yet</p>
              <Link to="/customer/services" className="mt-4 inline-block">
                <Button>
                  <Package className="h-4 w-4 mr-2" /> Browse Services
                </Button>
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {bookings.map((booking) => (
                <Link key={booking.id} to={`/customer/bookings/${booking.id}`}>
                  <div className="p-4 border rounded-lg hover:bg-gray-50 transition-colors">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-4 flex-1">
                        <div className="p-3 bg-primary-100 rounded-xl">
                          <Package className="h-6 w-6 text-primary-600" />
                        </div>
                        <div>
                          <div className="flex items-center gap-3">
                            <h3 className="font-semibold text-gray-900">{booking.service.name}</h3>
                            {getStatusBadge(booking.status)}
                          </div>
                          <div className="flex items-center gap-4 text-sm text-gray-500 mt-1">
                            <span className="flex items-center gap-1">
                              <Calendar className="h-4 w-4" /> {formatDate(booking.booking_date)}
                            </span>
                            <span className="flex items-center gap-1">
                              <Clock className="h-4 w-4" /> {formatTime(booking.start_time)} -{' '}
                              {formatTime(booking.end_time)}
                            </span>
                          </div>
                          <p className="text-sm text-gray-500 mt-1">
                            <MapPin className="h-4 w-4 inline mr-1" /> {booking.address}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-medium text-gray-900">{formatCurrency(booking.total_amount)}</p>
                        {booking.invoice && (
                          <Link
                            to={`/customer/invoices/${booking.invoice.id}`}
                            className="mt-2 inline-block text-sm text-primary-600 hover:underline"
                          >
                            View Invoice
                          </Link>
                        )}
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
  )
}

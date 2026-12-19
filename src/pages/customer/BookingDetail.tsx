import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { formatCurrency, formatDate, formatTime, getStatusBadgeClass } from '@/lib/utils'
import { AlertTriangle, ArrowLeft, FileText, MapPin, Package, User } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'

interface BookingDetail {
  id: string
  booking_date: string
  start_time: string
  end_time: string
  status: string
  address: string
  notes: string | null
  total_amount: number
  service: { name: string; description: string | null; duration_minutes: number; price: number }
  customer: {
    profile: { full_name: string; phone: string }
    address: string | null
    city: string | null
    pincode: string | null
  }
  worker: { profile: { full_name: string; phone: string } } | null
  invoice: { id: string; invoice_number: string; status: string } | null
}

export function CustomerBookingDetail() {
  const { id } = useParams<{ id: string }>()
  const { business, membership } = useAuth()
  const navigate = useNavigate()
  const [booking, setBooking] = useState<BookingDetail | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!business || !membership || !id) return
    fetchBooking()
  }, [business, membership, id])

  const fetchBooking = async () => {
    if (!business || !membership || !id) return
    setLoading(true)
    try {
      const { data: customer } = await supabase
        .from('customers')
        .select('id')
        .eq('profile_id', membership.profile_id)
        .single()
      if (!customer) return

      const { data, error } = await supabase
        .from('bookings')
        .select(
          `
        *,
        service:services(name, description, duration_minutes, price),
        customer:customers(profile:profiles(full_name, phone), address, city, pincode),
        worker:workers(profile:profiles(full_name, phone)),
        invoice:invoices(id, invoice_number, status)
      `,
        )
        .eq('id', id)
        .eq('customer_id', customer.id)
        .eq('business_id', business.id)
        .single()

      if (error) throw error
      setBooking({ ...data, invoice: Array.isArray(data.invoice) ? data.invoice[0] : data.invoice })
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Fetch booking error:', error)
      navigate('/customer/bookings')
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

  if (!booking)
    return (
      <div className="text-center py-8">
        <p className="text-gray-500">Booking not found</p>
        <Link to="/customer/bookings">
          <Button className="mt-4">Back to Bookings</Button>
        </Link>
      </div>
    )

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Link to="/customer/bookings">
            <Button variant="ghost">
              <ArrowLeft className="h-4 w-4 mr-1" /> Back
            </Button>
          </Link>
          <h1 className="text-2xl font-bold text-gray-900">{booking.service.name}</h1>
          <p className="text-gray-500">Booking ID: {booking.id.slice(0, 8)}...</p>
        </div>
        <div className="flex items-center gap-3">{getStatusBadge(booking.status)}</div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Package className="h-5 w-5" /> Service Details
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-gray-500">Date</p>
                  <p className="font-medium">{formatDate(booking.booking_date)}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500">Time</p>
                  <p className="font-medium">
                    {formatTime(booking.start_time)} - {formatTime(booking.end_time)}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-500">Duration</p>
                  <p className="font-medium">{booking.service.duration_minutes} min</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500">Price</p>
                  <p className="font-medium">{formatCurrency(booking.service.price)}</p>
                </div>
              </div>
              {booking.notes && (
                <div>
                  <p className="text-sm text-gray-500">Notes</p>
                  <p className="text-gray-600">{booking.notes}</p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MapPin className="h-5 w-5" /> Service Address
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-gray-600">{booking.address}</p>
            </CardContent>
          </Card>

          {booking.worker && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="h-5 w-5" /> Assigned Worker
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-green-100 rounded-lg">
                    <User className="h-5 w-5 text-green-600" />
                  </div>
                  <div>
                    <p className="font-medium">{booking.worker?.profile?.full_name}</p>
                    <p className="text-sm text-gray-500">{booking.worker?.profile?.phone}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-5 w-5" /> Your Details
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <p className="font-medium">{booking.customer?.profile?.full_name}</p>
              <p className="text-gray-500">{booking.customer?.profile?.phone}</p>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Booking Status</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="p-4 bg-gray-50 rounded-lg">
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
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-primary-600 rounded-full"></div>
                  <span>Booking confirmed</span>
                </div>
                {['assigned', 'in_progress', 'completed'].includes(booking.status) && (
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-green-600 rounded-full"></div>
                    <span>Worker assigned: {booking.worker?.profile.full_name || 'TBA'}</span>
                  </div>
                )}
                {['in_progress', 'completed'].includes(booking.status) && (
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-blue-600 rounded-full"></div>
                    <span>Service in progress</span>
                  </div>
                )}
                {booking.status === 'completed' && (
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-emerald-600 rounded-full"></div>
                    <span>Service completed</span>
                  </div>
                )}
                {booking.status === 'cancelled' && (
                  <div className="flex items-center gap-2 text-red-600">
                    <AlertTriangle className="h-4 w-4" />
                    <span>Booking cancelled</span>
                  </div>
                )}
              </div>

              {['assigned', 'pending'].includes(booking.status) && (
                <Button
                  variant="outline"
                  onClick={async () => {
                    if (!confirm('Cancel this booking?')) return
                    const { error } = await supabase.functions.invoke('update-job-status', {
                      body: { booking_id: booking.id, status: 'cancelled' },
                    })
                    if (error) return void toast.error('Unable to cancel this booking')
                    toast.success('Booking cancelled')
                    fetchBooking()
                  }}
                >
                  Cancel booking
                </Button>
              )}
              {booking.invoice && (
                <div className="pt-4 border-t">
                  <Link to={`/customer/invoices/${booking.invoice.id}`}>
                    <Button variant="outline" className="w-full">
                      <FileText className="h-4 w-4 mr-2" /> View Invoice #{booking.invoice.invoice_number}
                    </Button>
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

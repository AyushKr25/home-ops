import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { toast } from '@/components/ui/Toast'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { formatCurrency, formatDate, formatTime, getStatusBadgeClass } from '@/lib/utils'
import { AlertTriangle, Calendar, CheckCircle, Clock, MapPin, Package, Play, User } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

interface BookingDetail {
  id: string
  booking_date: string
  start_time: string
  end_time: string
  status: string
  address: string
  notes: string | null
  total_amount: number
  service: {
    name: string
    description: string | null
    duration_minutes: number
    price: number
    service_materials: Array<{ inventory_item: { name: string; unit: string }; quantity: number }>
  }
  customer: {
    profile: { full_name: string; phone: string }
    address: string | null
    city: string | null
    pincode: string | null
  }
}

export function WorkerBookingDetail() {
  const { id } = useParams<{ id: string }>()
  const { business, membership } = useAuth()
  const navigate = useNavigate()
  const [booking, setBooking] = useState<BookingDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState<string | null>(null)

  useEffect(() => {
    if (!business || !membership || !id) return
    fetchBooking()
  }, [business, membership, id])

  const fetchBooking = async () => {
    if (!business || !membership || !id) return
    setLoading(true)
    try {
      const { data: worker } = await supabase
        .from('workers')
        .select('id')
        .eq('profile_id', membership.profile_id)
        .single()
      if (!worker) return

      const { data, error } = await supabase
        .from('bookings')
        .select(
          `
        *,
        service:services(name, description, duration_minutes, price, service_materials(inventory_item:inventory_items(name, unit), quantity)),
        customer:customers(profile:profiles(full_name, phone), address, city, pincode)
      `,
        )
        .eq('id', id)
        .eq('worker_id', worker.id)
        .eq('business_id', business.id)
        .single()

      if (error) throw error
      setBooking(data)
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Fetch booking error:', error)
      toast.error('Booking not found')
      navigate('/worker/bookings')
    } finally {
      setLoading(false)
    }
  }

  const handleStartJob = async () => {
    if (!booking) return
    setActionLoading('start')
    try {
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/update-job-status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify({ booking_id: booking.id, status: 'in_progress' }),
      })
      if (!response.ok) throw new Error('Failed to start job')
      toast.success('Job started')
      fetchBooking()
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Start job error:', error)
      toast.error('Failed to start job')
    } finally {
      setActionLoading(null)
    }
  }

  const handleCompleteJob = async () => {
    if (!booking) return
    setActionLoading('complete')
    try {
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/complete-booking`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify({ booking_id: booking.id }),
      })
      if (!response.ok) throw new Error('Failed to complete job')
      toast.success('Job completed! Invoice generated.')
      fetchBooking()
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Complete job error:', error)
      toast.error('Failed to complete job')
    } finally {
      setActionLoading(null)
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
        <Button onClick={() => navigate('/worker/bookings')} className="mt-4">
          Back to Bookings
        </Button>
      </div>
    )

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Button variant="ghost" onClick={() => navigate('/worker/bookings')} className="mb-2">
            <Package className="h-4 w-4 mr-1" /> Back
          </Button>
          <h1 className="text-2xl font-bold text-gray-900">{booking.service.name}</h1>
          <p className="text-gray-500">Booking ID: {booking.id.slice(0, 8)}...</p>
        </div>
        <div className="flex items-center gap-3">{getStatusBadge(booking.status)}</div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-5 w-5" /> Customer Details
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-primary-100 rounded-lg">
                  <User className="h-5 w-5 text-primary-600" />
                </div>
                <div>
                  <p className="font-medium">{booking.customer?.profile?.full_name}</p>
                  <p className="text-sm text-gray-500">{booking.customer?.profile?.phone}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="p-2 bg-gray-100 rounded-lg">
                  <MapPin className="h-5 w-5 text-gray-600" />
                </div>
                <div className="text-sm text-gray-600">
                  {[booking.address, booking.customer?.city, booking.customer?.pincode]
                    .filter(Boolean)
                    .join(', ')}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="h-5 w-5" /> Job Details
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
                  <p className="font-medium">{booking.service.duration_minutes} minutes</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500">Service Price</p>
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
                <Package className="h-5 w-5" /> Required Materials
              </CardTitle>
            </CardHeader>
            <CardContent>
              {booking.service.service_materials?.length ? (
                <div className="space-y-2">
                  {booking.service.service_materials.map((mat, i) => (
                    <div key={i} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-primary-100 rounded-lg">
                          <Package className="h-5 w-5 text-primary-600" />
                        </div>
                        <div>
                          <p className="font-medium">{mat.inventory_item.name}</p>
                          <p className="text-sm text-gray-500">
                            Required: {mat.quantity} {mat.inventory_item.unit}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-500">No materials required for this service</p>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-5 w-5" /> Job Actions
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {booking.status === 'assigned' && (
                <Button
                  className="w-full py-3 text-lg"
                  onClick={handleStartJob}
                  loading={actionLoading === 'start'}
                >
                  <Play className="h-5 w-5 mr-2" /> Start Job
                </Button>
              )}
              {booking.status === 'in_progress' && (
                <Button
                  className="w-full py-3 text-lg bg-green-600 hover:bg-green-700"
                  onClick={handleCompleteJob}
                  loading={actionLoading === 'complete'}
                >
                  <CheckCircle className="h-5 w-5 mr-2" /> Complete Job
                </Button>
              )}
              {booking.status === 'completed' && (
                <div className="p-4 bg-green-50 border border-green-200 rounded-lg text-center">
                  <CheckCircle className="h-8 w-8 text-green-600 mx-auto mb-2" />
                  <p className="font-medium text-green-800">Job Completed</p>
                  <p className="text-sm text-green-700">Invoice has been generated</p>
                </div>
              )}
              {booking.status === 'cancelled' && (
                <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-center text-red-700">
                  <AlertTriangle className="h-8 w-8 mx-auto mb-2" /> This job was cancelled
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Service Details</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-gray-600">{booking.service.description || 'No description provided'}</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

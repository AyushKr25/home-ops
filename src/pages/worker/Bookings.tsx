import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Select } from '@/components/ui/Select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/Table'
import { toast } from '@/components/ui/Toast'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { formatDate, formatTime, getStatusBadgeClass } from '@/lib/utils'
import { CheckCircle, Eye, Play } from 'lucide-react'
import { useEffect, useState } from 'react'

interface Booking {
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
    duration_minutes: number
    service_materials: Array<{ inventory_item: { name: string; unit: string }; quantity: number }>
  }
  customer: { profile: { full_name: string; phone: string } }
}

export function WorkerBookings() {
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
      const { data: worker } = await supabase
        .from('workers')
        .select('id')
        .eq('profile_id', membership.profile_id)
        .single()
      if (!worker) return

      let query = supabase
        .from('bookings')
        .select(
          `
        *,
        service:services(name, duration_minutes, service_materials(inventory_item:inventory_items(name, unit), quantity)),
        customer:customers(profile:profiles(full_name, phone))
      `,
        )
        .eq('worker_id', worker.id)
        .eq('business_id', business.id)
        .order('booking_date', { ascending: false })
        .order('start_time', { ascending: false })

      if (statusFilter !== 'all') query = query.eq('status', statusFilter)

      const { data, error } = await query
      if (error) throw error
      setBookings(data || [])
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Fetch bookings error:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleStartJob = async (bookingId: string) => {
    try {
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/update-job-status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify({ booking_id: bookingId, status: 'in_progress' }),
      })
      if (!response.ok) {
        const err = await response.json().catch(() => null)
        toast.error(err?.error || 'Failed to start job')
        throw new Error('Failed to start job')
      }
      toast.success('Job started')
      fetchBookings()
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Start job error:', error)
    }
  }

  const handleCompleteJob = async (bookingId: string) => {
    try {
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/complete-booking`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify({ booking_id: bookingId }),
      })
      if (!response.ok) {
        const err = await response.json().catch(() => null)
        toast.error(err?.error || 'Failed to complete job')
        throw new Error('Failed to complete job')
      }
      toast.success('Job completed — invoice generated')
      fetchBookings()
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Complete job error:', error)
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
          <p className="text-gray-500">View and manage your assigned jobs</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All' },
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
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Service</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Date & Time</TableHead>
                <TableHead>Address</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Materials</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {bookings.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-gray-500 py-8">
                    No bookings
                  </TableCell>
                </TableRow>
              ) : (
                bookings.map((booking) => (
                  <TableRow key={booking.id}>
                    <TableCell className="font-medium">{booking.service.name}</TableCell>
                    <TableCell>
                      <div>{booking.customer?.profile?.full_name}</div>
                      <div className="text-xs text-gray-500">{booking.customer?.profile?.phone}</div>
                    </TableCell>
                    <TableCell>
                      <div>{formatDate(booking.booking_date)}</div>
                      <div className="text-xs text-gray-500">
                        {formatTime(booking.start_time)} - {formatTime(booking.end_time)}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-xs">{booking.address}</TableCell>
                    <TableCell>{getStatusBadge(booking.status)}</TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        {booking.service.service_materials?.map((mat, i) => (
                          <div key={i} className="text-xs text-gray-600">
                            {mat.inventory_item.name}: {mat.quantity} {mat.inventory_item.unit}
                          </div>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        {booking.status === 'assigned' && (
                          <Button size="sm" onClick={() => handleStartJob(booking.id)}>
                            <Play className="h-4 w-4 mr-1" /> Start
                          </Button>
                        )}
                        {booking.status === 'in_progress' && (
                          <Button size="sm" variant="primary" onClick={() => handleCompleteJob(booking.id)}>
                            <CheckCircle className="h-4 w-4 mr-1" /> Complete
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => (window.location.href = `/worker/bookings/${booking.id}`)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}

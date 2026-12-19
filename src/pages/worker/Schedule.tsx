import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { formatTime, getStatusBadgeClass } from '@/lib/utils'
import { addDays, addWeeks, endOfWeek, format, startOfWeek, subWeeks } from 'date-fns'
import { Calendar, ChevronLeft, ChevronRight, Clock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

export function WorkerSchedule() {
  const { business, membership } = useAuth()
  const [bookings, setBookings] = useState<any[]>([])
  const [currentWeek, setCurrentWeek] = useState(startOfWeek(new Date(), { weekStartsOn: 1 }))
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!business || !membership) return
    fetchSchedule()
  }, [business, membership, currentWeek])

  const fetchSchedule = async () => {
    if (!business || !membership) return
    setLoading(true)
    try {
      const { data: worker } = await supabase
        .from('workers')
        .select('id')
        .eq('profile_id', membership.profile_id)
        .single()
      if (!worker) return

      const weekStart = format(currentWeek, 'yyyy-MM-dd')
      const weekEnd = format(endOfWeek(currentWeek, { weekStartsOn: 1 }), 'yyyy-MM-dd')

      const { data, error } = await supabase
        .from('bookings')
        .select(
          `
        *,
        service:services(name),
        customer:customers(profile:profiles(full_name))
      `,
        )
        .eq('worker_id', worker.id)
        .eq('business_id', business.id)
        .gte('booking_date', weekStart)
        .lte('booking_date', weekEnd)
        .order('booking_date')
        .order('start_time')

      if (error) throw error
      setBookings(data || [])
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Fetch schedule error:', error)
    } finally {
      setLoading(false)
    }
  }

  const getDayBookings = (date: Date) => {
    const dateStr = format(date, 'yyyy-MM-dd')
    return bookings.filter((b) => b.booking_date === dateStr)
  }

  const getStatusBadge = (status: string) => (
    <Badge className={getStatusBadgeClass(status)}>{status.replace('_', ' ')}</Badge>
  )

  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(currentWeek, i))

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
          <h1 className="text-2xl font-bold text-gray-900">My Schedule</h1>
          <p className="text-gray-500">
            Week of {format(currentWeek, 'MMM d')} -{' '}
            {format(endOfWeek(currentWeek, { weekStartsOn: 1 }), 'MMM d, yyyy')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setCurrentWeek(subWeeks(currentWeek, 1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            onClick={() => setCurrentWeek(startOfWeek(new Date(), { weekStartsOn: 1 }))}
          >
            <Calendar className="h-4 w-4" />
          </Button>
          <Button variant="outline" onClick={() => setCurrentWeek(addWeeks(currentWeek, 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
        {weekDays.map((day) => (
          <Card key={day.toISOString()}>
            <CardHeader
              className={`pb-2 ${format(day, 'yyyy-MM-dd') === format(new Date(), 'yyyy-MM-dd') ? 'bg-primary-50' : ''}`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">{format(day, 'EEE')}</p>
                  <p className="text-xl font-bold">{format(day, 'd')}</p>
                </div>
                {format(day, 'yyyy-MM-dd') === format(new Date(), 'yyyy-MM-dd') && (
                  <Badge variant="success">Today</Badge>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {getDayBookings(day).length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-4">No jobs</p>
                ) : (
                  getDayBookings(day).map((booking) => (
                    <div key={booking.id} className="p-3 bg-gray-50 rounded-lg border">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-medium">{booking.service?.name}</span>
                        {getStatusBadge(booking.status)}
                      </div>
                      <div className="flex items-center gap-1 text-xs text-gray-500">
                        <Clock className="h-3 w-3" />
                        <span>
                          {formatTime(booking.start_time)} - {formatTime(booking.end_time)}
                        </span>
                      </div>
                      <div className="text-xs text-gray-500 truncate">
                        {booking.customer?.profile?.full_name}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

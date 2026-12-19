import { Badge } from '@/components/ui/Badge'
import { Card, CardContent } from '@/components/ui/Card'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { formatDate, formatTime, getPriorityBadgeClass, getStatusBadgeClass } from '@/lib/utils'
import { Briefcase, Calendar, CheckCircle, Clock, MapPin, Package } from 'lucide-react'
import { useEffect, useState } from 'react'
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
  customer: { profile: { full_name: string; phone: string } }
}

interface Task {
  id: string
  title: string
  status: string
  priority: string
  due_date: string | null
  category: string | null
}

export function WorkerDashboard() {
  const { user, business, membership } = useAuth()
  const [todaysBookings, setTodaysBookings] = useState<Booking[]>([])
  const [upcomingBookings, setUpcomingBookings] = useState<Booking[]>([])
  const [myTasks, setMyTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!business || !membership) return
    fetchDashboardData()
  }, [business, membership])

  const fetchDashboardData = async () => {
    if (!business || !membership) return
    try {
      const today = new Date().toISOString().split('T')[0]

      const [workerRes] = await Promise.all([
        supabase.from('workers').select('id').eq('profile_id', membership.profile_id).single(),
      ])

      if (!workerRes.data) return
      const workerId = workerRes.data.id

      const [bookingsRes, tasksRes] = await Promise.all([
        supabase
          .from('bookings')
          .select(
            `
          *,
          service:services(name, duration_minutes),
          customer:customers(profile:profiles(full_name, phone))
        `,
          )
          .eq('worker_id', workerId)
          .eq('business_id', business.id)
          .order('booking_date')
          .order('start_time'),
        supabase
          .from('tasks')
          .select('*')
          .eq('assignee_id', user?.user_id)
          .eq('business_id', business.id)
          .in('status', ['todo', 'in_progress', 'blocked'])
          .order('due_date', { ascending: true, nullsFirst: false })
          .limit(10),
      ])

      const bookings = bookingsRes.data || []
      const todayBookings = bookings.filter((b) => b.booking_date === today)
      const futureBookings = bookings.filter((b) => b.booking_date > today)

      setTodaysBookings(todayBookings)
      setUpcomingBookings(futureBookings.slice(0, 5))
      setMyTasks(tasksRes.data || [])
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Worker dashboard error:', error)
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
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Today’s work</h1>
        <p className="text-gray-500">Assigned visits and open tasks</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Today's Jobs</p>
                <p className="text-2xl font-bold text-gray-900">{todaysBookings.length}</p>
              </div>
              <Calendar className="h-8 w-8 text-blue-600" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Upcoming Jobs</p>
                <p className="text-2xl font-bold text-gray-900">{upcomingBookings.length}</p>
              </div>
              <Clock className="h-8 w-8 text-green-600" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">My Tasks</p>
                <p className="text-2xl font-bold text-gray-900">{myTasks.length}</p>
              </div>
              <CheckCircle className="h-8 w-8 text-purple-600" />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardContent className="p-4">
            <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Calendar className="h-5 w-5" /> Today's Schedule
            </h3>
            {todaysBookings.length === 0 ? (
              <div className="text-center py-8 text-gray-500">No jobs scheduled for today</div>
            ) : (
              <div className="space-y-3">
                {todaysBookings.map((booking) => (
                  <div key={booking.id} className="p-4 border rounded-lg bg-gray-50">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-primary-100 rounded-lg">
                          <Package className="h-5 w-5 text-primary-600" />
                        </div>
                        <div>
                          <p className="font-medium">{booking.service.name}</p>
                          <p className="text-sm text-gray-500">
                            {booking.customer?.profile?.full_name} • {booking.customer?.profile?.phone}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-medium">
                          {formatTime(booking.start_time)} - {formatTime(booking.end_time)}
                        </div>
                        {getStatusBadge(booking.status)}
                      </div>
                    </div>
                    <div className="mt-2 text-sm text-gray-600">
                      <MapPin className="h-4 w-4 inline mr-1" /> {booking.address}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Briefcase className="h-5 w-5" /> My Tasks
            </h3>
            {myTasks.length === 0 ? (
              <div className="text-center py-8 text-gray-500">No pending tasks</div>
            ) : (
              <div className="space-y-2">
                {myTasks.map((task) => (
                  <div key={task.id} className="p-3 border rounded-lg">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium">{task.title}</p>
                        <p className="text-sm text-gray-500">
                          {task.category || 'General'} •{' '}
                          {task.due_date ? `Due: ${formatDate(task.due_date)}` : 'No due date'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge className={getStatusBadgeClass(task.status)}>
                          {task.status.replace('_', ' ')}
                        </Badge>
                        <Badge className={getPriorityBadgeClass(task.priority)}>{task.priority}</Badge>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-4">
          <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Clock className="h-5 w-5" /> Upcoming Jobs
          </h3>
          {upcomingBookings.length === 0 ? (
            <div className="text-center py-8 text-gray-500">No upcoming jobs</div>
          ) : (
            <div className="space-y-2">
              {upcomingBookings.map((booking) => (
                <div key={booking.id} className="p-3 border rounded-lg flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-green-100 rounded-lg">
                      <Calendar className="h-5 w-5 text-green-600" />
                    </div>
                    <div>
                      <p className="font-medium">{booking.service.name}</p>
                      <p className="text-sm text-gray-500">
                        {formatDate(booking.booking_date)} at {formatTime(booking.start_time)} •{' '}
                        {booking.customer?.profile?.full_name}
                      </p>
                    </div>
                  </div>
                  {getStatusBadge(booking.status)}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

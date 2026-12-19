import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/Table'
import { toast } from '@/components/ui/Toast'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { formatCurrency, formatDate, formatTime, getStatusBadgeClass } from '@/lib/utils'
import { Booking, BookingStatus } from '@/types'
import { format } from 'date-fns'
import { Edit, Eye, Filter, Plus, Search, User } from 'lucide-react'
import { useEffect, useState } from 'react'

export function AdminBookings() {
  const { business } = useAuth()
  const [creating, setCreating] = useState(false)
  const [viewing, view] = useState<Booking | null>(null)
  const [bookings, setBookings] = useState<Booking[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [dateFilter, setDateFilter] = useState('')
  const [workerFilter, setWorkerFilter] = useState<string>('all')
  const [workers, setWorkers] = useState<Array<{ id: string; full_name: string }>>([])
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null)
  const [showAssignModal, setShowAssignModal] = useState(false)
  const [assignWorkerId, setAssignWorkerId] = useState('')

  useEffect(() => {
    if (!business) return
    fetchBookings()
    fetchWorkers()
  }, [business, statusFilter, dateFilter, workerFilter])

  const fetchBookings = async () => {
    if (!business) return
    setLoading(true)
    try {
      let query = supabase
        .from('bookings')
        .select(
          `
          *,
          service:services(name),
          customer:customers(profile:profiles(full_name, phone)),
          worker:workers(profile:profiles(full_name))
        `,
        )
        .eq('business_id', business.id)
        .order('booking_date', { ascending: false })
        .order('start_time', { ascending: false })

      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter)
      }
      if (dateFilter) {
        query = query.eq('booking_date', dateFilter)
      }
      if (workerFilter !== 'all') {
        query = query.eq('worker_id', workerFilter)
      }

      const { data, error } = await query.limit(100)
      if (error) throw error
      setBookings(data || [])
    } catch (error) {
      toast.error((error as Error).message || 'Unable to save changes')
      console.error('Fetch bookings error:', error)
    } finally {
      setLoading(false)
    }
  }

  const fetchWorkers = async () => {
    if (!business) return
    const { data } = await supabase
      .from('workers')
      .select('id, profile:profiles(full_name)')
      .eq('business_id', business.id)
      .eq('is_active', true)
    setWorkers(
      (data || []).map((w) => ({
        id: w.id,
        full_name: (Array.isArray(w.profile) ? w.profile[0] : w.profile)?.full_name || 'Worker',
      })),
    )
  }

  const handleAssignWorker = async () => {
    if (!selectedBooking || !assignWorkerId) return
    try {
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/assign-worker`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify({ booking_id: selectedBooking.id, worker_id: assignWorkerId }),
      })
      const data = await response.json()
      if (!response.ok) {
        toast.error(data.error || 'Failed to assign worker')
        throw new Error(data.error)
      }
      toast.success('Worker assigned successfully')
      fetchBookings()
      setShowAssignModal(false)
      setSelectedBooking(null)
    } catch (error) {
      toast.error((error as Error).message || 'Unable to save changes')
      console.error('Assign worker error:', error)
    }
  }

  const getStatusBadge = (status: BookingStatus) => (
    <Badge className={getStatusBadgeClass(status)}>{status.replace('_', ' ')}</Badge>
  )

  const visibleRows = bookings.filter((row) =>
    JSON.stringify(row).toLowerCase().includes(search.trim().toLowerCase()),
  )
  if (loading) {
    return (
      <Card>
        <CardContent className="h-64 flex items-center justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-3 border-primary-600 border-t-transparent" />
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Bookings</h1>
          <p className="text-gray-500">Manage all service bookings</p>
        </div>
        <Button onClick={() => setCreating(true)}>
          <Plus className="h-4 w-4 mr-2" />
          New Booking
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Search bookings..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All Statuses' },
                { value: 'pending', label: 'Pending' },
                { value: 'assigned', label: 'Assigned' },
                { value: 'in_progress', label: 'In Progress' },
                { value: 'completed', label: 'Completed' },
                { value: 'cancelled', label: 'Cancelled' },
              ]}
            />
            <Input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              label="Date"
            />
            <Select
              value={workerFilter}
              onChange={(e) => setWorkerFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All Workers' },
                ...workers.map((w) => ({ value: w.id, label: w.full_name })),
              ]}
            />
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setSearch('')
                  setStatusFilter('all')
                  setDateFilter('')
                  setWorkerFilter('all')
                }}
              >
                <Filter className="h-4 w-4 mr-2" /> Clear
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Booking ID</TableHead>
                <TableHead>Service</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Date & Time</TableHead>
                <TableHead>Worker</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-gray-500 py-8">
                    No bookings found
                  </TableCell>
                </TableRow>
              ) : (
                visibleRows.map((booking) => (
                  <TableRow key={booking.id}>
                    <TableCell className="font-mono text-sm">{booking.id.slice(0, 8)}...</TableCell>
                    <TableCell>{booking.service?.name}</TableCell>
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
                    <TableCell>
                      {booking.status === 'pending' ? (
                        <span>Awaiting approval</span>
                      ) : booking.worker?.profile?.full_name ? (
                        <span>{booking.worker.profile.full_name}</span>
                      ) : (
                        <span className="text-gray-400">Unassigned</span>
                      )}
                    </TableCell>
                    <TableCell>{getStatusBadge(booking.status)}</TableCell>
                    <TableCell className="font-medium">{formatCurrency(booking.total_amount)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label="View booking"
                          onClick={() => view(booking)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        {booking.status === 'pending' && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSelectedBooking(booking)
                              setAssignWorkerId(booking.worker_id || '')
                              setShowAssignModal(true)
                            }}
                          >
                            <User className="h-4 w-4 mr-1" /> Assign
                          </Button>
                        )}
                        {booking.status === 'assigned' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label="Change worker"
                            onClick={() => {
                              setSelectedBooking(booking)
                              setAssignWorkerId(booking.worker_id || '')
                              setShowAssignModal(true)
                            }}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {creating && (
        <NewVisit
          close={() => setCreating(false)}
          saved={() => {
            setCreating(false)
            fetchBookings()
          }}
        />
      )}
      <Modal open={!!viewing} onOpenChange={() => view(null)} title={viewing?.service?.name || 'Booking'}>
        {viewing && (
          <div className="grid gap-4">
            <p>
              {formatDate(viewing.booking_date)} · {formatTime(viewing.start_time)} –{' '}
              {formatTime(viewing.end_time)}
            </p>
            <p>
              {viewing.customer?.profile?.full_name} · {viewing.customer?.profile?.phone}
            </p>
            <p>{viewing.address}</p>
            <p>{viewing.notes}</p>
            <p>
              {formatCurrency(viewing.total_amount)} · {viewing.status.replace('_', ' ')}
            </p>
            {['pending', 'assigned'].includes(viewing.status) && (
              <Button
                variant="outline"
                onClick={async () => {
                  if (!confirm('Cancel this visit?')) return
                  try {
                    await operation('update-job-status', { booking_id: viewing.id, status: 'cancelled' })
                    view(null)
                    fetchBookings()
                  } catch (e) {
                    toast.error((e as Error).message)
                  }
                }}
              >
                Cancel visit
              </Button>
            )}
          </div>
        )}
      </Modal>
      <Modal
        open={showAssignModal}
        onOpenChange={setShowAssignModal}
        title="Assign Worker"
        description={`Assign a worker to booking ${selectedBooking?.id.slice(0, 8)}...`}
        size="sm"
      >
        <div className="space-y-4">
          <Select
            label="Select Worker"
            value={assignWorkerId}
            onChange={(e) => setAssignWorkerId(e.target.value)}
            options={workers.map((w) => ({ value: w.id, label: w.full_name }))}
            placeholder="Choose a worker"
          />
          <div className="flex justify-end gap-2 pt-4">
            <Button variant="outline" onClick={() => setShowAssignModal(false)}>
              Cancel
            </Button>
            <Button disabled={!assignWorkerId} onClick={handleAssignWorker}>
              Assign Worker
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

async function operation(name: string, body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke(name, { body })
  if (error) {
    const detail = await error.context?.json?.().catch(() => null)
    throw new Error(detail?.error || error.message)
  }
  return data
}

function NewVisit({ close, saved }: { close: () => void; saved: () => void }) {
  const [services, setServices] = useState<{ value: string; label: string }[]>([])
  const [people, setPeople] = useState<{ value: string; label: string }[]>([])
  const [service, selectService] = useState('')
  const [day, setDay] = useState('')
  const [slots, setSlots] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    async function load() {
      const [{ data: s }, { data: p }] = await Promise.all([
        supabase.from('services').select('id,name').eq('is_active', true).throwOnError(),
        supabase.from('customers').select('id,profile:profiles(full_name)').throwOnError(),
      ])
      setServices(s.map((x) => ({ value: x.id, label: x.name })))
      setPeople(
        p.map((x) => ({
          value: x.id,
          label: (Array.isArray(x.profile) ? x.profile[0] : x.profile)?.full_name || 'Customer',
        })),
      )
    }
    load().catch((e) => toast.error(e.message))
  }, [])
  useEffect(() => {
    let current = true
    setSlots([])
    if (!service || !day) return
    setLoading(true)
    operation('get-available-slots', { service_id: service, booking_date: day })
      .then((data) => {
        if (current) setSlots(data.slots.map((r: { start_time: string }) => r.start_time))
      })
      .catch((e) => toast.error(e.message))
      .finally(() => {
        if (current) setLoading(false)
      })
    return () => {
      current = false
    }
  }, [service, day])
  return (
    <Modal open onOpenChange={close} title="New booking">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault()
          setSaving(true)
          try {
            await operation('create-booking', Object.fromEntries(new FormData(e.currentTarget)))
            toast.success('Visit requested')
            saved()
          } catch (e) {
            toast.error((e as Error).message)
          } finally {
            setSaving(false)
          }
        }}
      >
        <Select
          name="customer_id"
          label="Customer"
          required
          defaultValue=""
          placeholder="Select customer"
          options={people}
        />
        <Select
          name="service_id"
          label="Service"
          required
          value={service}
          onChange={(e) => selectService(e.target.value)}
          placeholder="Select service"
          options={services}
        />
        <Input
          name="booking_date"
          type="date"
          label="Visit date"
          required
          value={day}
          onChange={(e) => setDay(e.target.value)}
          min={format(new Date(), 'yyyy-MM-dd')}
        />
        <Select
          name="start_time"
          label="Start time"
          required
          defaultValue=""
          placeholder={
            loading ? 'Loading times' : day && service && !slots.length ? 'No available times' : 'Select time'
          }
          options={slots.map((t) => ({ value: t, label: formatTime(t) }))}
        />
        <Input name="address" label="Service address" required minLength={3} />
        <Input name="notes" label="Visit notes" />
        <Button disabled={!slots.length} loading={saving}>
          Create booking
        </Button>
      </form>
    </Modal>
  )
}

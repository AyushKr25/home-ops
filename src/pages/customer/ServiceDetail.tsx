import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { toast } from '@/components/ui/Toast'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { formatCurrency, formatTime } from '@/lib/utils'
import { format } from 'date-fns'
import { ArrowLeft, Calendar, CheckCircle, Star } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'

interface ServiceDetail {
  id: string
  name: string
  description: string | null
  price: number
  duration_minutes: number
  rating: number
  is_active: boolean
  image_url: string | null
  category: { name: string }
}

export function CustomerServiceDetail() {
  const { id: idParam } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const id = idParam || searchParams.get('service') || ''
  const { business } = useAuth()
  const navigate = useNavigate()
  const [service, setService] = useState<ServiceDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedDate, setSelectedDate] = useState<string>('')
  const [availableSlots, setAvailableSlots] = useState<Array<{ start_time: string; end_time: string }>>([])
  const [selectedSlot, setSelectedSlot] = useState<{ start_time: string; end_time: string } | null>(null)
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [bookingLoading, setBookingLoading] = useState(false)
  const [address, setAddress] = useState('')
  const [notes, setNotes] = useState('')

  useEffect(() => {
    if (!id) {
      navigate('/customer/services')
      return
    }
    if (!business) return
    fetchService()
  }, [business, id])

  const fetchService = async () => {
    if (!business || !id) return
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('services')
        .select('*, category:service_categories(name)')
        .eq('id', id)
        .eq('business_id', business.id)
        .eq('is_active', true)
        .single()
      if (error) throw error
      setService(data)
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Fetch service error:', error)
      navigate('/customer/services')
    } finally {
      setLoading(false)
    }
  }

  const fetchAvailableSlots = async () => {
    if (!selectedDate || !id) return
    setAvailableSlots([])
    setSelectedSlot(null)
    setSlotsLoading(true)
    try {
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/get-available-slots`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify({ service_id: id, booking_date: selectedDate }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error)
      setAvailableSlots(data.slots || [])
      setSelectedSlot(null)
    } catch (error) {
      toast.error('Could not load time slots. Try another date.')
    } finally {
      setSlotsLoading(false)
    }
  }

  useEffect(() => {
    if (selectedDate) fetchAvailableSlots()
  }, [selectedDate, id])

  const handleBook = async () => {
    if (!selectedDate || !selectedSlot) return
    if (address.trim().length < 3) return void toast.error('Enter your service address')
    setBookingLoading(true)
    try {
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-booking`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify({
          service_id: id,
          booking_date: selectedDate,
          start_time: selectedSlot.start_time,
          end_time: selectedSlot.end_time,
          address,
          notes,
        }),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) {
        toast.error(result?.error || 'Booking failed. Please try again.')
        return
      }
      toast.success('Booking requested')
      navigate('/customer/bookings')
    } catch (error) {
      toast.error((error as Error).message || 'Unable to save changes')
      console.error('Booking error:', error)
      toast.error('Something went wrong. Please check your connection and try again.')
    } finally {
      setBookingLoading(false)
    }
  }

  if (loading)
    return (
      <Card>
        <CardContent className="h-64 flex items-center justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-3 border-primary-600 border-t-transparent" />
        </CardContent>
      </Card>
    )

  if (!service)
    return (
      <div className="text-center py-8">
        <p className="text-gray-500">Service not found</p>
        <Link to="/customer/services">
          <Button className="mt-4">Back to Services</Button>
        </Link>
      </div>
    )

  return (
    <div className="space-y-6">
      <Link to="/customer/services">
        <Button variant="ghost">
          <ArrowLeft className="h-4 w-4 mr-1" /> Back to Services
        </Button>
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {service.image_url && (
            <Card>
              <CardContent className="p-0">
                <img
                  src={service.image_url}
                  alt={service.name}
                  className="w-full h-64 object-cover rounded-t-xl"
                />
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <div className="flex items-start justify-between">
                <div>
                  <Badge variant="outline" className="mb-2">
                    {service.category?.name}
                  </Badge>
                  <CardTitle>{service.name}</CardTitle>
                  <div className="flex items-center gap-4 mt-2 text-sm text-gray-500">
                    <span className="flex items-center gap-1 text-yellow-500">
                      <Star className="h-4 w-4 fill-current" /> {service.rating.toFixed(1)}
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="h-4 w-4" /> {service.duration_minutes} min
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-bold text-primary-600">{formatCurrency(service.price)}</p>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-gray-600 mb-6">{service.description || 'No description available'}</p>
              <div className="grid grid-cols-2 gap-4 mb-6">
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-500">Duration</p>
                  <p className="font-medium">{service.duration_minutes} minutes</p>
                </div>
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-500">Price</p>
                  <p className="font-medium text-primary-600">{formatCurrency(service.price)}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Book This Service</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Select Date</label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  min={format(new Date(), 'yyyy-MM-dd')}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
                />
              </div>

              {selectedDate && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Available Time Slots</label>
                  {slotsLoading ? (
                    <div className="flex gap-2">
                      <div className="animate-pulse h-10 w-20 bg-gray-200 rounded" />
                      <div className="animate-pulse h-10 w-20 bg-gray-200 rounded" />
                    </div>
                  ) : availableSlots.length === 0 ? (
                    <p className="text-gray-500">No available slots for this date</p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {availableSlots.map((slot, i) => (
                        <Button
                          key={i}
                          variant={selectedSlot?.start_time === slot.start_time ? 'primary' : 'outline'}
                          className="h-12"
                          onClick={() => setSelectedSlot(slot)}
                        >
                          {formatTime(slot.start_time)} - {formatTime(slot.end_time)}
                        </Button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Service Address</label>
                <textarea
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  rows={3}
                  placeholder="Enter service address"
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes (Optional)</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  placeholder="Any special instructions"
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
                />
              </div>

              <Button
                className="w-full py-3 text-lg"
                onClick={handleBook}
                loading={bookingLoading}
                disabled={!selectedDate || !selectedSlot || !address}
              >
                <CheckCircle className="h-5 w-5 mr-2" /> Confirm Booking
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

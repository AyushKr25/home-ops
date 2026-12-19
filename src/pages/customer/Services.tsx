import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { formatCurrency } from '@/lib/utils'
import { ArrowRight, Calendar, Clock, Search, Star } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'

interface Service {
  id: string
  name: string
  description: string | null
  price: number
  duration_minutes: number
  rating: number
  is_active: boolean
  image_url: string | null
  category: { id: string; name: string }
}

export function CustomerServices() {
  const { business } = useAuth()
  const [services, setServices] = useState<Service[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')

  useEffect(() => {
    if (!business) return
    fetchServices()
  }, [business])

  const fetchServices = async () => {
    if (!business) return
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('services')
        .select('*, category:service_categories(id,name)')
        .eq('business_id', business.id)
        .eq('is_active', true)
        .order('name')
      if (error) throw error
      setServices(data || [])
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Fetch services error:', error)
    } finally {
      setLoading(false)
    }
  }

  const filteredServices = services.filter(
    (s) =>
      s.name.toLowerCase().includes(search.toLowerCase()) &&
      (categoryFilter === 'all' || s.category?.id === categoryFilter),
  )

  const categories = [
    ...new Map(services.filter((s) => s.category).map((s) => [s.category.id, s.category])).values(),
  ]

  if (loading)
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="h-48 animate-pulse bg-gray-100" />
          </Card>
        ))}
      </div>
    )

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Our Services</h1>
        <p className="text-gray-500">Browse and book our professional services</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search services..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
              />
            </div>
            <select
              className="border rounded-lg px-3"
              value={categoryFilter}
              aria-label="Service category"
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="all">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredServices.length === 0 ? (
          <div className="col-span-full text-center py-12 text-gray-500">No services found</div>
        ) : (
          filteredServices.map((service) => (
            <Card key={service.id} className="overflow-hidden hover:shadow-lg transition-shadow">
              {service.image_url && (
                <img src={service.image_url} alt={service.name} className="w-full h-40 object-cover" />
              )}
              <CardContent className="p-4">
                <div className="flex items-start justify-between mb-2">
                  <Badge variant="outline">{service.category?.name}</Badge>
                  <div className="flex items-center gap-1 text-yellow-500">
                    <Star className="h-4 w-4 fill-current" />
                    <span className="font-medium">{service.rating.toFixed(1)}</span>
                  </div>
                </div>
                <h3 className="text-lg font-semibold text-gray-900 mb-1">{service.name}</h3>
                <p className="text-sm text-gray-600 mb-3 line-clamp-2">
                  {service.description || 'No description available'}
                </p>
                <div className="flex items-center gap-4 text-sm text-gray-500 mb-4">
                  <span className="flex items-center gap-1">
                    <Calendar className="h-4 w-4" /> {service.duration_minutes} min
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="h-4 w-4" /> {formatCurrency(service.price)}
                  </span>
                </div>
                <Link to={`/customer/book?service=${service.id}`}>
                  <Button className="w-full">
                    <ArrowRight className="h-4 w-4 mr-2" /> Book Now
                  </Button>
                </Link>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  )
}

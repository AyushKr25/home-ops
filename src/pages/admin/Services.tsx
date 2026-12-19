import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/Table'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { formatCurrency } from '@/lib/utils'
import { Service, ServiceCategory } from '@/types'
import { zodResolver } from '@hookform/resolvers/zod'
import { Boxes, Edit, Plus, ToggleLeft, ToggleRight, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

const serviceSchema = z.object({
  name: z.string().min(2, 'Name is required'),
  description: z.string().optional(),
  category_id: z.string().min(1, 'Category is required'),
  price: z.number().min(0, 'Price must be positive'),
  duration_minutes: z.number().min(15, 'Duration must be at least 15 minutes'),
  rating: z.number().min(0).max(5),
  is_active: z.boolean(),
})

type ServiceForm = z.infer<typeof serviceSchema>

export function AdminServices() {
  const { business } = useAuth()
  const [materials, showMaterials] = useState<Service | null>(null)
  const [services, setServices] = useState<Service[]>([])
  const [categories, setCategories] = useState<ServiceCategory[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingService, setEditingService] = useState<Service | null>(null)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
    watch,
  } = useForm<ServiceForm>({
    resolver: zodResolver(serviceSchema),
    defaultValues: {
      name: '',
      description: '',
      category_id: '',
      price: 0,
      duration_minutes: 60,
      rating: 0,
      is_active: true,
    },
  })

  useEffect(() => {
    if (!business) return
    fetchData()
  }, [business])

  const fetchData = async () => {
    if (!business) return
    setLoading(true)
    try {
      const [servicesRes, categoriesRes] = await Promise.all([
        supabase
          .from('services')
          .select('*, category:service_categories(name)')
          .eq('business_id', business.id)
          .order('created_at', { ascending: false }),
        supabase.from('service_categories').select('*').eq('business_id', business.id).order('display_order'),
      ])
      if (servicesRes.error) throw servicesRes.error
      if (categoriesRes.error) throw categoriesRes.error
      setServices(servicesRes.data || [])
      setCategories(categoriesRes.data || [])
    } catch (error) {
      toast.error((error as Error).message || 'Unable to save changes')
      console.error('Fetch services error:', error)
    } finally {
      setLoading(false)
    }
  }

  const openCreateModal = () => {
    setEditingService(null)
    reset({
      name: '',
      description: '',
      category_id: categories[0]?.id || '',
      price: 0,
      duration_minutes: 60,
      rating: 0,
      is_active: true,
    })
    setShowModal(true)
  }

  const openEditModal = (service: Service) => {
    setEditingService(service)
    reset({
      name: service.name,
      description: service.description || '',
      category_id: service.category_id,
      price: service.price,
      duration_minutes: service.duration_minutes,
      rating: service.rating,
      is_active: service.is_active,
    })
    setShowModal(true)
  }

  const onSubmit = async (data: ServiceForm) => {
    if (!business) return
    try {
      if (editingService) {
        const { error } = await supabase
          .from('services')
          .update({ ...data, updated_at: new Date().toISOString() })
          .eq('id', editingService.id)
        if (error) throw error
      } else {
        const { error } = await supabase.from('services').insert({ ...data, business_id: business.id })
        if (error) throw error
      }
      fetchData()
      setShowModal(false)
    } catch (error) {
      toast.error((error as Error).message || 'Unable to save changes')
      console.error('Save service error:', error)
    }
  }

  const handleDelete = async (service: Service) => {
    if (!confirm('Delete this service?')) return
    try {
      await supabase.from('services').delete().eq('id', service.id).throwOnError()
      fetchData()
    } catch (error) {
      toast.error((error as Error).message || 'Unable to save changes')
      console.error('Delete service error:', error)
    }
  }

  const handleToggleActive = async (service: Service) => {
    try {
      await supabase
        .from('services')
        .update({ is_active: !service.is_active })
        .eq('id', service.id)
        .throwOnError()
      fetchData()
    } catch (error) {
      toast.error((error as Error).message || 'Unable to save changes')
      console.error('Toggle service error:', error)
    }
  }

  const filteredServices = services.filter(
    (s) =>
      (categoryFilter === 'all' || s.category_id === categoryFilter) &&
      s.name.toLowerCase().includes(search.toLowerCase()),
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
          <h1 className="text-2xl font-bold text-gray-900">Services</h1>
          <p className="text-gray-500">Manage your service catalog</p>
        </div>
        <Button onClick={openCreateModal}>
          <Plus className="h-4 w-4 mr-2" /> Add Service
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              placeholder="Search services..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All Categories' },
                ...categories.map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Service</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Duration</TableHead>
                <TableHead>Price</TableHead>
                <TableHead>Rating</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredServices.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-gray-500 py-8">
                    No services found
                  </TableCell>
                </TableRow>
              ) : (
                filteredServices.map((service) => (
                  <TableRow key={service.id}>
                    <TableCell className="font-medium">{service.name}</TableCell>
                    <TableCell>{service.category?.name}</TableCell>
                    <TableCell>{service.duration_minutes} min</TableCell>
                    <TableCell className="font-medium">{formatCurrency(service.price)}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Boxes className="h-4 w-4 text-yellow-500 fill-current" />
                        <span>{service.rating.toFixed(1)}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={service.is_active ? 'success' : 'danger'}>
                        {service.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={() => showMaterials(service)}>
                          Supplies
                        </Button>
                        <Button
                          aria-label="Change availability"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleToggleActive(service)}
                        >
                          {service.is_active ? (
                            <ToggleRight className="h-4 w-4" />
                          ) : (
                            <ToggleLeft className="h-4 w-4" />
                          )}
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => openEditModal(service)}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDelete(service)}
                          className="text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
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

      {materials && <Materials service={materials} close={() => showMaterials(null)} />}
      <Modal
        open={showModal}
        onOpenChange={setShowModal}
        title={editingService ? 'Edit Service' : 'Add Service'}
        size="lg"
      >
        <form
          onSubmit={handleSubmit(onSubmit, () =>
            toast.error('Check the highlighted fields and complete all required values'),
          )}
          className="space-y-4"
        >
          <Input label="Service Name" {...register('name')} error={errors.name?.message} />
          <Input label="Description" {...register('description')} placeholder="Optional description" />
          <Select
            label="Category"
            {...register('category_id')}
            error={errors.category_id?.message}
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
          />
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Price (₹)"
              type="number"
              step="1"
              min="0"
              {...register('price', { valueAsNumber: true })}
              error={errors.price?.message}
            />
            <Input
              label="Duration (minutes)"
              type="number"
              step="15"
              min="15"
              {...register('duration_minutes', { valueAsNumber: true })}
              error={errors.duration_minutes?.message}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Rating"
              type="number"
              step="0.1"
              min="0"
              max="5"
              {...register('rating', { valueAsNumber: true })}
              error={errors.rating?.message}
            />
            <div className="flex items-end">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  {...register('is_active')}
                  className="h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                />
                <span className="text-sm font-medium text-gray-700">Active</span>
              </label>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button type="button" variant="outline" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingService ? 'Update' : 'Create'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
function Materials({ service, close }: { service: Service; close: () => void }) {
  const [items, setItems] = useState<{ id: string; name: string; unit: string; current_stock: number }[]>([])
  const [used, setUsed] = useState<{ id: string; inventory_item_id: string; quantity: number }[]>([])
  const [selected, choose] = useState('')
  const [quantity, setQuantity] = useState('1')
  async function load() {
    const [{ data: i }, { data: u }] = await Promise.all([
      supabase
        .from('inventory_items')
        .select('id,name,unit,current_stock')
        .eq('is_active', true)
        .order('name')
        .throwOnError(),
      supabase
        .from('service_materials')
        .select('id,inventory_item_id,quantity')
        .eq('service_id', service.id)
        .throwOnError(),
    ])
    setItems(i)
    setUsed(u)
  }
  useEffect(() => {
    load().catch((e) => toast.error(e.message))
  }, [service.id])
  return (
    <Modal open title={service.name + ' supplies'} onOpenChange={close}>
      <p className="text-sm text-gray-600">Each completed visit deducts these supplies from inventory.</p>
      {used.map((row) => {
        const item = items.find((i) => i.id === row.inventory_item_id)
        return (
          <div key={row.id} className="flex justify-between items-center py-3 border-b text-sm">
            {item?.name || 'Inactive item'} · {row.quantity} {item?.unit}
            <Button
              variant="ghost"
              onClick={async () => {
                const { error } = await supabase.from('service_materials').delete().eq('id', row.id)
                if (error) return void toast.error(error.message)
                await load()
              }}
            >
              Remove
            </Button>
          </div>
        )
      })}
      <form
        className="grid gap-4 mt-6"
        onSubmit={async (e) => {
          e.preventDefault()
          const item = items.find((i) => i.id === selected)
          if (!item) return
          const { error } = await supabase
            .from('service_materials')
            .insert({
              service_id: service.id,
              inventory_item_id: item.id,
              quantity: Number(quantity),
              unit: item.unit,
            })
          if (error) return void toast.error(error.message)
          choose('')
          setQuantity('1')
          await load()
        }}
      >
        <Select
          label="Supply"
          required
          value={selected}
          onChange={(e) => choose(e.target.value)}
          placeholder="Choose an item"
          options={items
            .filter((i) => !used.some((r) => r.inventory_item_id === i.id))
            .map((i) => ({
              value: i.id,
              label: i.name + ' · ' + i.current_stock + ' ' + i.unit + ' in stock',
            }))}
        />
        <Input
          type="number"
          label="Quantity per job"
          min="0.01"
          step="0.01"
          value={quantity}
          required
          onChange={(e) => setQuantity(e.target.value)}
        />
        <Button disabled={!selected}>Add supply</Button>
      </form>
    </Modal>
  )
}

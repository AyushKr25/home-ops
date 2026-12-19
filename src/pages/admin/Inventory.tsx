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
import { InventoryCategory, InventoryItem } from '@/types'
import { zodResolver } from '@hookform/resolvers/zod'
import { Edit, Minus, Plus, Plus as PlusIcon, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

const inventorySchema = z.object({
  name: z.string().min(2, 'Name is required'),
  description: z.string().optional(),
  category_id: z.string().min(1, 'Category is required'),
  sku: z.string().min(1, 'SKU is required'),
  unit: z.string().min(1, 'Unit is required'),
  purchase_cost: z.number().min(0),
  selling_price: z.number().min(0),
  current_stock: z.number().min(0),
  reorder_level: z.number().min(0),
  is_active: z.boolean(),
})

type InventoryForm = z.infer<typeof inventorySchema>

export function AdminInventory() {
  const { business } = useAuth()
  const [items, setItems] = useState<InventoryItem[]>([])
  const [categories, setCategories] = useState<InventoryCategory[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [stockFilter, setStockFilter] = useState<string>('all')

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
    watch,
    setValue,
  } = useForm<InventoryForm>({
    resolver: zodResolver(inventorySchema),
    defaultValues: {
      name: '',
      description: '',
      category_id: '',
      sku: '',
      unit: '',
      purchase_cost: 0,
      selling_price: 0,
      current_stock: 0,
      reorder_level: 0,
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
      const [itemsRes, categoriesRes] = await Promise.all([
        supabase
          .from('inventory_items')
          .select('*, category:inventory_categories(name)')
          .eq('business_id', business.id)
          .order('name'),
        supabase.from('inventory_categories').select('*').eq('business_id', business.id).order('name'),
      ])
      if (itemsRes.error) throw itemsRes.error
      if (categoriesRes.error) throw categoriesRes.error
      setItems(itemsRes.data || [])
      setCategories(categoriesRes.data || [])
    } catch (error) {
      toast.error((error as Error).message || 'Unable to save changes')
      console.error('Fetch inventory error:', error)
    } finally {
      setLoading(false)
    }
  }

  const openCreateModal = () => {
    setEditingItem(null)
    reset({
      name: '',
      description: '',
      category_id: categories[0]?.id || '',
      sku: '',
      unit: '',
      purchase_cost: 0,
      selling_price: 0,
      current_stock: 0,
      reorder_level: 0,
      is_active: true,
    })
    setShowModal(true)
  }

  const openEditModal = (item: InventoryItem) => {
    setEditingItem(item)
    reset({
      name: item.name,
      description: item.description || '',
      category_id: item.category_id,
      sku: item.sku,
      unit: item.unit,
      purchase_cost: item.purchase_cost,
      selling_price: item.selling_price,
      current_stock: item.current_stock,
      reorder_level: item.reorder_level,
      is_active: item.is_active,
    })
    setShowModal(true)
  }

  const onSubmit = async (data: InventoryForm) => {
    if (!business) return
    try {
      if (editingItem) {
        await supabase
          .from('inventory_items')
          .update({ ...data, updated_at: new Date().toISOString() })
          .eq('id', editingItem.id)
          .throwOnError()
      } else {
        await supabase
          .from('inventory_items')
          .insert({ ...data, business_id: business.id })
          .throwOnError()
      }
      fetchData()
      setShowModal(false)
    } catch (error) {
      toast.error((error as Error).message || 'Unable to save changes')
      console.error('Save inventory error:', error)
    }
  }

  const handleDelete = async (item: InventoryItem) => {
    if (!confirm('Delete this item?')) return
    try {
      await supabase.from('inventory_items').delete().eq('id', item.id).throwOnError()
      fetchData()
    } catch (error) {
      toast.error((error as Error).message || 'Unable to save changes')
      console.error('Delete inventory error:', error)
    }
  }

  const handleStockAdjust = async (item: InventoryItem, delta: number) => {
    try {
      await supabase.rpc('adjust_stock', { item: item.id, kind: 'inventory_items', delta }).throwOnError()
      fetchData()
    } catch (error) {
      toast.error((error as Error).message || 'Unable to save changes')
      console.error('Stock adjust error:', error)
    }
  }

  const filteredItems = items.filter((item) => {
    const matchesSearch =
      item.name.toLowerCase().includes(search.toLowerCase()) ||
      item.sku.toLowerCase().includes(search.toLowerCase())
    const matchesCategory = categoryFilter === 'all' || item.category_id === categoryFilter
    let matchesStock = true
    if (stockFilter === 'low')
      matchesStock =
        Number(item.current_stock) <= Number(item.reorder_level) && Number(item.current_stock) > 0
    if (stockFilter === 'out') matchesStock = Number(item.current_stock) <= 0
    return matchesSearch && matchesCategory && matchesStock
  })

  const getStockStatus = (item: InventoryItem) => {
    const stock = Number(item.current_stock)
    const reorder = Number(item.reorder_level)
    if (stock <= 0) return { label: 'Out of Stock', variant: 'danger' as const }
    if (stock <= reorder) return { label: 'Low Stock', variant: 'warning' as const }
    return { label: 'In Stock', variant: 'success' as const }
  }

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
          <h1 className="text-2xl font-bold text-gray-900">Inventory</h1>
          <p className="text-gray-500">Manage materials and consumables</p>
        </div>
        <Button onClick={openCreateModal}>
          <Plus className="h-4 w-4 mr-2" /> Add Item
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <Input placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} />
            <Select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All Categories' },
                ...categories.map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
            <Select
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All Stock' },
                { value: 'low', label: 'Low Stock' },
                { value: 'out', label: 'Out of Stock' },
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
                <TableHead>Item</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead>Unit</TableHead>
                <TableHead>Cost</TableHead>
                <TableHead>Price</TableHead>
                <TableHead>Stock</TableHead>
                <TableHead>Reorder</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center text-gray-500 py-8">
                    No items
                  </TableCell>
                </TableRow>
              ) : (
                filteredItems.map((item) => {
                  const status = getStockStatus(item)
                  return (
                    <TableRow key={item.id}>
                      <TableCell className="font-medium">{item.name}</TableCell>
                      <TableCell>{item.category?.name}</TableCell>
                      <TableCell className="font-mono text-sm">{item.sku}</TableCell>
                      <TableCell>{item.unit}</TableCell>
                      <TableCell>{formatCurrency(item.purchase_cost)}</TableCell>
                      <TableCell>{formatCurrency(item.selling_price)}</TableCell>
                      <TableCell className="font-medium">
                        {item.current_stock} {item.unit}
                      </TableCell>
                      <TableCell>
                        {item.reorder_level} {item.unit}
                      </TableCell>
                      <TableCell>
                        <Badge variant={status.variant}>{status.label}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="sm" onClick={() => handleStockAdjust(item, -1)}>
                            <Minus className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => handleStockAdjust(item, 1)}>
                            <PlusIcon className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => openEditModal(item)}>
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDelete(item)}
                            className="text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Modal
        open={showModal}
        onOpenChange={setShowModal}
        title={editingItem ? 'Edit Item' : 'Add Inventory Item'}
        size="lg"
      >
        <form
          onSubmit={handleSubmit(onSubmit, () =>
            toast.error('Check the highlighted fields and complete all required values'),
          )}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Name" {...register('name')} error={errors.name?.message} />
            <Select
              label="Category"
              {...register('category_id')}
              error={errors.category_id?.message}
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="SKU" {...register('sku')} error={errors.sku?.message} />
            <Input label="Unit (e.g., L, units, kg)" {...register('unit')} error={errors.unit?.message} />
          </div>
          <Input label="Description" {...register('description')} />
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <Input
              label="Purchase Cost"
              type="number"
              step="0.01"
              {...register('purchase_cost', { valueAsNumber: true })}
            />
            <Input
              label="Selling Price"
              type="number"
              step="0.01"
              {...register('selling_price', { valueAsNumber: true })}
            />
            <Input
              label="Current Stock"
              type="number"
              step="0.01"
              {...register('current_stock', { valueAsNumber: true })}
            />
            <Input
              label="Reorder Level"
              type="number"
              step="0.01"
              {...register('reorder_level', { valueAsNumber: true })}
            />
          </div>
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
          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button type="button" variant="outline" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingItem ? 'Update' : 'Create'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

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
import { Product, ProductCategory } from '@/types'
import { zodResolver } from '@hookform/resolvers/zod'
import { Edit, Minus, Plus, Plus as PlusIcon, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

const productSchema = z.object({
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

type ProductForm = z.infer<typeof productSchema>

export function AdminProducts() {
  const { business } = useAuth()
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<ProductCategory[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [stockFilter, setStockFilter] = useState<string>('all')

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ProductForm>({
    resolver: zodResolver(productSchema),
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
      const [productsRes, categoriesRes] = await Promise.all([
        supabase
          .from('products')
          .select('*, category:product_categories(name)')
          .eq('business_id', business.id)
          .order('name'),
        supabase.from('product_categories').select('*').eq('business_id', business.id).order('name'),
      ])
      if (productsRes.error) throw productsRes.error
      if (categoriesRes.error) throw categoriesRes.error
      setProducts(productsRes.data || [])
      setCategories(categoriesRes.data || [])
    } catch (error) {
      toast.error((error as Error).message || 'Unable to save changes')
      console.error('Fetch products error:', error)
    } finally {
      setLoading(false)
    }
  }

  const openCreateModal = () => {
    setEditingProduct(null)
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

  const openEditModal = (product: Product) => {
    setEditingProduct(product)
    reset({
      name: product.name,
      description: product.description || '',
      category_id: product.category_id,
      sku: product.sku,
      unit: product.unit,
      purchase_cost: product.purchase_cost,
      selling_price: product.selling_price,
      current_stock: product.current_stock,
      reorder_level: product.reorder_level,
      is_active: product.is_active,
    })
    setShowModal(true)
  }

  const onSubmit = async (data: ProductForm) => {
    if (!business) return
    try {
      if (editingProduct) {
        await supabase
          .from('products')
          .update({ ...data, updated_at: new Date().toISOString() })
          .eq('id', editingProduct.id)
          .throwOnError()
      } else {
        await supabase
          .from('products')
          .insert({ ...data, business_id: business.id })
          .throwOnError()
      }
      fetchData()
      setShowModal(false)
    } catch (error) {
      toast.error((error as Error).message || 'Unable to save changes')
      console.error('Save product error:', error)
    }
  }

  const handleDelete = async (product: Product) => {
    if (!confirm('Delete this product?')) return
    try {
      await supabase.from('products').delete().eq('id', product.id).throwOnError()
      fetchData()
    } catch (error) {
      toast.error((error as Error).message || 'Unable to save changes')
      console.error('Delete product error:', error)
    }
  }

  const handleStockAdjust = async (product: Product, delta: number) => {
    try {
      await supabase.rpc('adjust_stock', { item: product.id, kind: 'products', delta }).throwOnError()
      fetchData()
    } catch (error) {
      toast.error((error as Error).message || 'Unable to save changes')
      console.error('Stock adjust error:', error)
    }
  }

  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.sku.toLowerCase().includes(search.toLowerCase())
    const matchesCategory = categoryFilter === 'all' || p.category_id === categoryFilter
    let matchesStock = true
    if (stockFilter === 'low')
      matchesStock = Number(p.current_stock) <= Number(p.reorder_level) && Number(p.current_stock) > 0
    if (stockFilter === 'out') matchesStock = Number(p.current_stock) <= 0
    return matchesSearch && matchesCategory && matchesStock
  })

  const getStockStatus = (product: Product) => {
    const stock = Number(product.current_stock)
    const reorder = Number(product.reorder_level)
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
          <h1 className="text-2xl font-bold text-gray-900">Products</h1>
          <p className="text-gray-500">Manage sellable products</p>
        </div>
        <Button onClick={openCreateModal}>
          <Plus className="h-4 w-4 mr-2" /> Add Product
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
                <TableHead>Product</TableHead>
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
              {filteredProducts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center text-gray-500 py-8">
                    No products
                  </TableCell>
                </TableRow>
              ) : (
                filteredProducts.map((product) => {
                  const status = getStockStatus(product)
                  return (
                    <TableRow key={product.id}>
                      <TableCell className="font-medium">{product.name}</TableCell>
                      <TableCell>{product.category?.name}</TableCell>
                      <TableCell className="font-mono text-sm">{product.sku}</TableCell>
                      <TableCell>{product.unit}</TableCell>
                      <TableCell>{formatCurrency(product.purchase_cost)}</TableCell>
                      <TableCell>{formatCurrency(product.selling_price)}</TableCell>
                      <TableCell className="font-medium">
                        {product.current_stock} {product.unit}
                      </TableCell>
                      <TableCell>
                        {product.reorder_level} {product.unit}
                      </TableCell>
                      <TableCell>
                        <Badge variant={status.variant}>{status.label}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="sm" onClick={() => handleStockAdjust(product, -1)}>
                            <Minus className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => handleStockAdjust(product, 1)}>
                            <PlusIcon className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => openEditModal(product)}>
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDelete(product)}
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
        title={editingProduct ? 'Edit Product' : 'Add Product'}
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
            <Input label="Unit" {...register('unit')} error={errors.unit?.message} />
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
            <Button type="submit">{editingProduct ? 'Update' : 'Create'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

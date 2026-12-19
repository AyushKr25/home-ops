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
import { formatCurrency, formatDate, formatTime } from '@/lib/utils'
import { Sale } from '@/types'
import { zodResolver } from '@hookform/resolvers/zod'
import { DollarSign, Package, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

const saleSchema = z.object({
  customer_id: z.string().optional(),
  items: z
    .array(
      z.object({
        product_id: z.string().min(1, 'Product required'),
        quantity: z.number().min(0.01, 'Quantity required'),
        unit_price: z.number().min(0, 'Price required'),
        discount: z.number(),
      }),
    )
    .min(1, 'At least one item required'),
  payment_method: z.enum(['upi', 'cash', 'bank_transfer', 'card', 'other']),
  payment_reference: z.string().optional(),
  notes: z.string().optional(),
})

type SaleForm = z.infer<typeof saleSchema>

export function AdminSales() {
  const { business } = useAuth()
  const [sales, setSales] = useState<Sale[]>([])
  const [products, setProducts] = useState<
    Array<{ id: string; name: string; selling_price: number; current_stock: number; unit: string }>
  >([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [search, setSearch] = useState('')
  const [dateFilter, setDateFilter] = useState('')
  const [productFilter, setProductFilter] = useState<string>('all')

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
    watch,
    setValue,
    control,
  } = useForm<SaleForm>({
    resolver: zodResolver(saleSchema),
    defaultValues: {
      customer_id: '',
      items: [{ product_id: '', quantity: 1, unit_price: 0, discount: 0 }],
      payment_method: 'cash',
      payment_reference: '',
      notes: '',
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
      const [salesRes, productsRes] = await Promise.all([
        supabase
          .from('sales')
          .select(
            '*, items:sale_items(*, product:products(*)), customer:customers(profile:profiles(full_name))',
          )
          .eq('business_id', business.id)
          .order('sale_date', { ascending: false })
          .limit(100),
        supabase
          .from('products')
          .select('id, name, selling_price, current_stock, unit')
          .eq('business_id', business.id)
          .eq('is_active', true),
      ])
      if (salesRes.error) throw salesRes.error
      if (productsRes.error) throw productsRes.error
      setSales(salesRes.data || [])
      setProducts(productsRes.data || [])
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Fetch sales error:', error)
    } finally {
      setLoading(false)
    }
  }

  const openCreateModal = () => {
    reset({
      customer_id: '',
      items: [{ product_id: '', quantity: 1, unit_price: 0, discount: 0 }],
      payment_method: 'cash',
      payment_reference: '',
      notes: '',
    })
    setShowModal(true)
  }

  const onSubmit = async (data: SaleForm) => {
    if (!business) return
    try {
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-sale`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify(data),
      })
      const result = await response.json()
      if (!response.ok) {
        toast.error(result.error || 'Failed to record sale')
        throw new Error(result.error)
      }
      toast.success('Sale recorded — stock updated')
      fetchData()
      setShowModal(false)
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Create sale error:', error)
    }
  }

  const filteredSales = sales.filter((s) => {
    const matchesSearch =
      s.id.toLowerCase().includes(search.toLowerCase()) ||
      s.customer?.profile?.full_name?.toLowerCase().includes(search.toLowerCase())
    const matchesDate = !dateFilter || s.sale_date.startsWith(dateFilter)
    return (
      matchesSearch &&
      matchesDate &&
      (productFilter === 'all' || s.items?.some((i) => i.product_id === productFilter))
    )
  })

  const items = watch('items')
  const addItem = () =>
    setValue('items', [...items, { product_id: '', quantity: 1, unit_price: 0, discount: 0 }])
  const removeItem = (index: number) =>
    setValue(
      'items',
      items.filter((_, i) => i !== index),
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
          <h1 className="text-2xl font-bold text-gray-900">Sales</h1>
          <p className="text-gray-500">Record product sales</p>
        </div>
        <Button onClick={openCreateModal}>
          <Plus className="h-4 w-4 mr-2" /> New Sale
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} />
            <Select
              aria-label="Filter product"
              value={productFilter}
              onChange={(e) => setProductFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All products' },
                ...products.map((p) => ({ value: p.id, label: p.name })),
              ]}
            />
            <Input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Sale ID</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Items</TableHead>
                <TableHead>Payment</TableHead>
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredSales.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-gray-500 py-8">
                    No sales
                  </TableCell>
                </TableRow>
              ) : (
                filteredSales.map((sale) => (
                  <TableRow key={sale.id}>
                    <TableCell className="font-mono text-sm">{sale.id.slice(0, 8)}...</TableCell>
                    <TableCell>{sale.customer?.profile?.full_name || 'Walk-in'}</TableCell>
                    <TableCell>
                      <div>{formatDate(sale.sale_date)}</div>
                      <div className="text-xs text-gray-500">{formatTime(sale.sale_date)}</div>
                    </TableCell>
                    <TableCell>{sale.items?.length || 0} items</TableCell>
                    <TableCell>
                      <Badge variant="outline">{sale.payment_method.toUpperCase()}</Badge>
                    </TableCell>
                    <TableCell className="text-right font-medium">{formatCurrency(sale.total)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Modal open={showModal} onOpenChange={setShowModal} title="New Sale" size="lg">
        <form
          onSubmit={handleSubmit(onSubmit, () =>
            toast.error('Check the highlighted fields and complete all required values'),
          )}
          className="space-y-4"
        >
          <div className="space-y-4">
            <h4 className="font-medium">Items</h4>
            {items.map((item, index) => (
              <div key={index} className="grid grid-cols-1 sm:grid-cols-5 gap-2 p-3 border rounded-lg">
                <Select
                  {...register(`items.${index}.product_id`, {
                    onChange: (e) => {
                      const product = products.find((p) => p.id === e.target.value)
                      if (product) setValue(`items.${index}.unit_price`, product.selling_price)
                    },
                  })}
                  options={[
                    { value: '', label: 'Select Product' },
                    ...products.map((p) => ({
                      value: p.id,
                      label: `${p.name} (${formatCurrency(p.selling_price)}/${p.unit}, Stock: ${p.current_stock})`,
                    })),
                  ]}
                />
                <Input
                  type="number"
                  step="0.01"
                  placeholder="Qty"
                  {...register(`items.${index}.quantity`, { valueAsNumber: true })}
                />
                <Input
                  type="number"
                  step="0.01"
                  placeholder="Price"
                  {...register(`items.${index}.unit_price`, { valueAsNumber: true })}
                />
                <Input
                  type="number"
                  step="0.01"
                  placeholder="Discount"
                  {...register(`items.${index}.discount`, { valueAsNumber: true })}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => removeItem(index)}
                  className="text-red-600"
                >
                  <Package className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <Button type="button" variant="outline" onClick={addItem} className="w-fit">
              <Plus className="h-4 w-4 mr-2" /> Add Item
            </Button>
          </div>
          <Select
            label="Payment Method"
            {...register('payment_method')}
            options={[
              { value: 'upi', label: 'UPI' },
              { value: 'cash', label: 'Cash' },
              { value: 'bank_transfer', label: 'Bank Transfer' },
              { value: 'card', label: 'Card' },
              { value: 'other', label: 'Other' },
            ]}
          />
          <Input label="Payment Reference" {...register('payment_reference')} placeholder="Transaction ID" />
          <Input label="Notes" {...register('notes')} />
          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button type="button" variant="outline" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit">
              <DollarSign className="h-4 w-4 mr-2" /> Record Sale
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

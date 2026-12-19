import { Badge } from '@/components/ui/Badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/Table'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

interface InventoryItem {
  id: string
  name: string
  sku: string
  unit: string
  current_stock: number
  reorder_level: number
  selling_price: number
  category: { name: string }
}

export function WorkerInventory() {
  const { business } = useAuth()
  const [items, setItems] = useState<InventoryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [stockFilter, setStockFilter] = useState<string>('all')

  useEffect(() => {
    if (!business) return
    fetchInventory()
  }, [business])

  const fetchInventory = async () => {
    if (!business) return
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('inventory_items')
        .select('*, category:inventory_categories(name)')
        .eq('business_id', business.id)
        .eq('is_active', true)
        .order('name')
      if (error) throw error
      setItems(data || [])
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Fetch inventory error:', error)
    } finally {
      setLoading(false)
    }
  }

  const filteredItems = items.filter((item) => {
    const matchesSearch =
      item.name.toLowerCase().includes(search.toLowerCase()) ||
      item.sku.toLowerCase().includes(search.toLowerCase())
    let matchesStock = true
    if (stockFilter === 'low')
      matchesStock =
        Number(item.current_stock) <= Number(item.reorder_level) && Number(item.current_stock) > 0
    if (stockFilter === 'out') matchesStock = Number(item.current_stock) <= 0
    return matchesSearch && matchesStock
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
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Inventory</h1>
        <p className="text-gray-500">View inventory levels</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input placeholder="Search items..." value={search} onChange={(e) => setSearch(e.target.value)} />
            <Select
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All' },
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
                <TableHead>Stock</TableHead>
                <TableHead>Reorder</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-gray-500 py-8">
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
                      <TableCell className="font-medium">
                        {item.current_stock} {item.unit}
                      </TableCell>
                      <TableCell>
                        {item.reorder_level} {item.unit}
                      </TableCell>
                      <TableCell>
                        <Badge variant={status.variant}>{status.label}</Badge>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}

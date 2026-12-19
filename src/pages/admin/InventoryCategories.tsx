import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/Table'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { InventoryCategory } from '@/types'
import { zodResolver } from '@hookform/resolvers/zod'
import { Edit, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

const categorySchema = z.object({
  name: z.string().min(2, 'Name is required'),
  description: z.string().optional(),
})

type CategoryForm = z.infer<typeof categorySchema>

export function AdminInventoryCategories() {
  const { business } = useAuth()
  const [categories, setCategories] = useState<InventoryCategory[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingCategory, setEditingCategory] = useState<InventoryCategory | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CategoryForm>({
    resolver: zodResolver(categorySchema),
    defaultValues: { name: '', description: '' },
  })

  useEffect(() => {
    if (!business) return
    fetchCategories()
  }, [business])

  const fetchCategories = async () => {
    if (!business) return
    const { data, error } = await supabase
      .from('inventory_categories')
      .select('*')
      .eq('business_id', business.id)
      .order('name')
    if (error) throw error
    setCategories(data || [])
    setLoading(false)
  }

  const openCreateModal = () => {
    setEditingCategory(null)
    reset({ name: '', description: '' })
    setShowModal(true)
  }
  const openEditModal = (cat: InventoryCategory) => {
    setEditingCategory(cat)
    reset({ name: cat.name, description: cat.description || '' })
    setShowModal(true)
  }

  const onSubmit = async (data: CategoryForm) => {
    if (!business) return
    try {
      if (editingCategory) {
        await supabase
          .from('inventory_categories')
          .update({ ...data, updated_at: new Date().toISOString() })
          .eq('id', editingCategory.id)
          .throwOnError()
      } else {
        await supabase
          .from('inventory_categories')
          .insert({ ...data, business_id: business.id })
          .throwOnError()
      }
      fetchCategories()
      setShowModal(false)
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Save category error:', error)
    }
  }

  const handleDelete = async (cat: InventoryCategory) => {
    if (!confirm('Delete this category?')) return
    try {
      await supabase.from('inventory_categories').delete().eq('id', cat.id).throwOnError()
      fetchCategories()
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Delete category error:', error)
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

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Inventory Categories</h1>
          <p className="text-gray-500">Organize your inventory items</p>
        </div>
        <Button onClick={openCreateModal}>
          <Plus className="h-4 w-4 mr-2" /> Add Category
        </Button>
      </div>
      <Card>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {categories.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={3} className="text-center text-gray-500 py-8">
                    No categories
                  </TableCell>
                </TableRow>
              ) : (
                categories.map((cat) => (
                  <TableRow key={cat.id}>
                    <TableCell className="font-medium">{cat.name}</TableCell>
                    <TableCell>{cat.description || '—'}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button variant="ghost" size="sm" onClick={() => openEditModal(cat)}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDelete(cat)}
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
      <Modal
        open={showModal}
        onOpenChange={setShowModal}
        title={editingCategory ? 'Edit Category' : 'Add Category'}
      >
        <form
          onSubmit={handleSubmit(onSubmit, () =>
            toast.error('Check the highlighted fields and complete all required values'),
          )}
          className="space-y-4"
        >
          <Input label="Name" {...register('name')} error={errors.name?.message} />
          <Input label="Description" {...register('description')} />
          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button type="button" variant="outline" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingCategory ? 'Update' : 'Create'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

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
import { formatCurrency, formatDate } from '@/lib/utils'
import { Expense, ExpenseCategory, ExpenseGroup } from '@/types'
import { zodResolver } from '@hookform/resolvers/zod'
import { DollarSign, Plus, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

const expenseSchema = z.object({
  group_id: z.string().optional(),
  category_id: z.string().min(1, 'Category required'),
  payer_id: z.string().min(1, 'Payer required'),
  amount: z.number().min(0.01, 'Amount required'),
  description: z.string().optional(),
  expense_date: z.string().min(1, 'Date required'),
  split_type: z.enum(['equal', 'percentage', 'custom']),
  splits: z
    .array(
      z.object({
        user_id: z.string().min(1, 'User required'),
        amount: z.number().min(0, 'Amount required'),
        percentage: z.number().optional(),
      }),
    )
    .min(1, 'At least one split required'),
  inventory_item_id: z.string().optional(),
})

type ExpenseForm = z.infer<typeof expenseSchema>

export function AdminExpenses() {
  const { business } = useAuth()
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [categories, setCategories] = useState<ExpenseCategory[]>([])
  const [groups, setGroups] = useState<ExpenseGroup[]>([])
  const [team, setMembers] = useState<Array<{ id: string; user_id: string; full_name: string }>>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [dateFilter, setDateFilter] = useState('')

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
    watch,
    setValue,
    control,
  } = useForm<ExpenseForm>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      group_id: '',
      category_id: '',
      payer_id: '',
      amount: 0,
      description: '',
      expense_date: new Date().toISOString().split('T')[0],
      split_type: 'equal',
      splits: [{ user_id: '', amount: 0 }],
      inventory_item_id: '',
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
      const [expensesRes, categoriesRes, groupsRes, membersRes] = await Promise.all([
        // payer_id references auth.users, so the payer name is resolved client-side from profiles
        supabase
          .from('expenses')
          .select(
            '*, category:expense_categories(name), group:expense_groups(name), splits:expense_splits(*, profile:profiles(full_name))',
          )
          .eq('business_id', business.id)
          .order('expense_date', { ascending: false })
          .limit(100),
        supabase.from('expense_categories').select('*').eq('business_id', business.id),
        supabase
          .from('expense_groups')
          .select('*,members:expense_group_members(user_id)')
          .eq('business_id', business.id),
        supabase
          .from('profiles')
          .select('id, user_id, full_name')
          .in('role', ['business_admin', 'worker'])
          .eq('business_id', business.id),
      ])
      if (expensesRes.error) throw expensesRes.error
      if (categoriesRes.error) throw categoriesRes.error
      if (groupsRes.error) throw groupsRes.error
      if (membersRes.error) throw membersRes.error
      setExpenses(expensesRes.data || [])
      setCategories(categoriesRes.data || [])
      setGroups(groupsRes.data || [])
      setMembers(membersRes.data || [])
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Fetch expenses error:', error)
    } finally {
      setLoading(false)
    }
  }

  const openCreateModal = () => {
    reset({
      group_id: '',
      category_id: categories[0]?.id || '',
      payer_id: '',
      amount: 0,
      description: '',
      expense_date: new Date().toISOString().split('T')[0],
      split_type: 'equal',
      splits: [{ user_id: '', amount: 0 }],
      inventory_item_id: '',
    })
    setShowModal(true)
  }

  const onSubmit = async (data: ExpenseForm) => {
    if (!business) return
    try {
      // Build splits server-side expectations: user_id is the auth.users id
      const total = data.amount
      let payloadSplits = data.splits.filter((s) => s.user_id)
      if (data.split_type === 'percentage') {
        payloadSplits = payloadSplits.map((s) => ({
          ...s,
          amount: Math.round(total * (s.percentage || 0)) / 100,
        }))
      } else if (data.split_type === 'equal') {
        const share = Math.floor((total / payloadSplits.length) * 100) / 100
        const remainder = Math.round((total - share * payloadSplits.length) * 100) / 100
        payloadSplits = payloadSplits.map((s, i) => ({ ...s, amount: i === 0 ? share + remainder : share }))
      }
      if (data.split_type === 'percentage' && payloadSplits.length) {
        const difference = total - payloadSplits.reduce((n, s) => n + s.amount, 0)
        if (Math.abs(difference) < 0.05)
          payloadSplits[0].amount = Number((payloadSplits[0].amount + difference).toFixed(2))
      }
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-expense`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify({ ...data, group_id: data.group_id || null, splits: payloadSplits }),
      })
      const result = await response.json()
      if (!response.ok) {
        toast.error(result.error || 'Failed to record expense')
        throw new Error(result.error)
      }
      toast.success('Expense recorded')
      fetchData()
      setShowModal(false)
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Create expense error:', error)
    }
  }

  const filteredExpenses = expenses.filter((e) => {
    const matchesSearch =
      e.description?.toLowerCase().includes(search.toLowerCase()) ||
      e.category?.name.toLowerCase().includes(search.toLowerCase())
    const matchesCategory = categoryFilter === 'all' || e.category_id === categoryFilter
    const matchesDate = !dateFilter || e.expense_date === dateFilter
    return matchesSearch && matchesCategory && matchesDate
  })

  const walletId = watch('group_id')
  const members = walletId
    ? team.filter((m) => groups.find((g) => g.id === walletId)?.members?.some((p) => p.user_id === m.user_id))
    : team
  const splits = watch('splits')
  const addSplit = () => setValue('splits', [...splits, { user_id: '', amount: 0 }])
  const removeSplit = (index: number) =>
    setValue(
      'splits',
      splits.filter((_, i) => i !== index),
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
          <h1 className="text-2xl font-bold text-gray-900">Expenses</h1>
          <p className="text-gray-500">Track business expenses</p>
        </div>
        <Button onClick={openCreateModal}>
          <Plus className="h-4 w-4 mr-2" /> Add Expense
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
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All Categories' },
                ...categories.map((c) => ({ value: c.id, label: c.name })),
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
                <TableHead>Date</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>Payer</TableHead>
                <TableHead>Split</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredExpenses.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-gray-500 py-8">
                    No expenses
                  </TableCell>
                </TableRow>
              ) : (
                filteredExpenses.map((expense) => {
                  const payerName =
                    members.find((m) => m.user_id === expense.payer_id)?.full_name || 'Unknown'
                  return (
                    <TableRow key={expense.id}>
                      <TableCell>{formatDate(expense.expense_date)}</TableCell>
                      <TableCell>{expense.category?.name}</TableCell>
                      <TableCell>{expense.description || '—'}</TableCell>
                      <TableCell>{payerName}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{expense.split_type}</Badge>
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        {formatCurrency(expense.amount)}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Modal open={showModal} onOpenChange={setShowModal} title="New Expense" size="lg">
        <form
          onSubmit={handleSubmit(onSubmit, () =>
            toast.error('Check the highlighted fields and complete all required values'),
          )}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Category"
              {...register('category_id')}
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
            />
            <Select
              label="Group (Optional)"
              {...register('group_id')}
              options={[
                { value: '', label: 'No Group' },
                ...groups.map((g) => ({ value: g.id, label: g.name })),
              ]}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Payer"
              {...register('payer_id')}
              placeholder="Select participant"
              options={members.map((m) => ({ value: m.user_id, label: m.full_name }))}
            />
            <Input
              label="Amount"
              type="number"
              step="0.01"
              {...register('amount', { valueAsNumber: true })}
            />
          </div>
          <Input label="Description" {...register('description')} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Date" type="date" {...register('expense_date')} />
            <Select
              label="Split Type"
              {...register('split_type')}
              options={[
                { value: 'equal', label: 'Equal' },
                { value: 'percentage', label: 'Percentage' },
                { value: 'custom', label: 'Custom Amounts' },
              ]}
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="font-medium">Splits</h4>
              <div className="flex gap-2">
                {watch('split_type') === 'equal' && members.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const total = Number(watch('amount')) || 0
                      const n = members.length
                      const share = Math.floor((total / n) * 100) / 100
                      const remainder = Math.round((total - share * n) * 100) / 100
                      setValue(
                        'splits',
                        members.map((m, i) => ({
                          user_id: m.user_id,
                          amount: i === 0 ? share + remainder : share,
                        })),
                      )
                    }}
                  >
                    Split among all members
                  </Button>
                )}
              </div>
            </div>
            {splits.map((split, index) => (
              <div key={index} className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-3 border rounded-lg">
                <Select
                  {...register(`splits.${index}.user_id`)}
                  placeholder="Select participant"
                  options={members.map((m) => ({ value: m.user_id, label: m.full_name }))}
                />
                {watch('split_type') === 'percentage' ? (
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="Percentage %"
                    {...register(`splits.${index}.percentage`, { valueAsNumber: true })}
                  />
                ) : (
                  <Input
                    readOnly={watch('split_type') === 'equal'}
                    type="number"
                    step="0.01"
                    placeholder="Amount"
                    {...register(`splits.${index}.amount`, { valueAsNumber: true })}
                  />
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => removeSplit(index)}
                  className="text-red-600"
                >
                  <Users className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <Button type="button" variant="outline" onClick={addSplit} className="w-fit">
              <Plus className="h-4 w-4 mr-2" /> Add Split
            </Button>
          </div>
          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button type="button" variant="outline" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit">
              <DollarSign className="h-4 w-4 mr-2" /> Record Expense
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

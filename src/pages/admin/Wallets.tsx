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
import { ExpenseGroup } from '@/types'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRightLeft, DollarSign, Edit, Plus, Trash2, UserMinus, UserPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

const groupSchema = z.object({
  name: z.string().min(2, 'Name required'),
  description: z.string().optional(),
})

type GroupForm = z.infer<typeof groupSchema>

const settlementSchema = z.object({
  from_user_id: z.string().min(1, 'From user required'),
  to_user_id: z.string().min(1, 'To user required'),
  amount: z.number().min(0.01, 'Amount required'),
  payment_method: z.enum(['upi', 'cash', 'bank_transfer', 'card', 'other']),
  reference: z.string().optional(),
  notes: z.string().optional(),
})

type SettlementForm = z.infer<typeof settlementSchema>

export function AdminWallets() {
  const { business } = useAuth()
  const [groups, setGroups] = useState<ExpenseGroup[]>([])
  const [members, setMembers] = useState<Array<{ id: string; user_id: string; full_name: string }>>([])
  const [expenses, setExpenses] = useState<
    Array<{
      id: string
      group_id: string | null
      payer_id: string
      splits: Array<{ user_id: string; amount: number; is_settled: boolean }>
    }>
  >([])
  const [settlements, setSettlements] = useState<
    Array<{ group_id: string; from_user_id: string; to_user_id: string; amount: number }>
  >([])
  const [loading, setLoading] = useState(true)
  const [showGroupModal, setShowGroupModal] = useState(false)
  const [showSettlementModal, setShowSettlementModal] = useState(false)
  const [showMembersModal, setShowMembersModal] = useState(false)
  const [showBalancesModal, setShowBalancesModal] = useState(false)
  const [selectedGroup, setSelectedGroup] = useState<ExpenseGroup | null>(null)
  const [editingGroup, setEditingGroup] = useState<ExpenseGroup | null>(null)
  const [addMemberProfileId, setAddMemberProfileId] = useState('')
  const [search, setSearch] = useState('')

  const {
    register: groupRegister,
    handleSubmit: groupHandleSubmit,
    reset: groupReset,
    formState: { errors: groupErrors },
  } = useForm<GroupForm>({
    resolver: zodResolver(groupSchema),
    defaultValues: { name: '', description: '' },
  })

  const {
    register: settlementRegister,
    handleSubmit: settlementHandleSubmit,
    reset: settlementReset,
    formState: { errors: settlementErrors },
  } = useForm<SettlementForm>({
    resolver: zodResolver(settlementSchema),
    defaultValues: {
      from_user_id: '',
      to_user_id: '',
      amount: 0,
      payment_method: 'cash',
      reference: '',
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
      const [groupsRes, membersRes, expensesRes, settlementsRes] = await Promise.all([
        supabase
          .from('expense_groups')
          .select('*, members:expense_group_members(*, profile:profiles(full_name))')
          .eq('business_id', business.id),
        supabase
          .from('profiles')
          .select('id, user_id, full_name')
          .in('role', ['business_admin', 'worker'])
          .eq('business_id', business.id),
        supabase
          .from('expenses')
          .select('id, group_id, payer_id, splits:expense_splits(user_id, amount, is_settled)')
          .eq('business_id', business.id),
        supabase
          .from('settlements')
          .select('group_id, from_user_id, to_user_id, amount')
          .eq('business_id', business.id),
      ])
      if (groupsRes.error) throw groupsRes.error
      if (membersRes.error) throw membersRes.error
      if (expensesRes.error) throw expensesRes.error
      if (settlementsRes.error) throw settlementsRes.error
      setGroups(groupsRes.data || [])
      setMembers(membersRes.data || [])
      setExpenses(expensesRes.data || [])
      setSettlements(settlementsRes.data || [])
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Fetch wallets error:', error)
    } finally {
      setLoading(false)
    }
  }

  // Balance per member = what they paid for the group minus their unsettled share
  const computeBalances = (groupId: string) => {
    const groupExpenses = expenses.filter((e) => e.group_id === groupId)
    const result: Record<string, { paid: number; owed: number }> = {}
    for (const exp of groupExpenses) {
      result[exp.payer_id] = result[exp.payer_id] || { paid: 0, owed: 0 }
      result[exp.payer_id].paid += (exp.splits || []).reduce(
        (sum: number, s: any) => sum + Number(s.amount),
        0,
      )
      for (const s of exp.splits || []) {
        result[s.user_id] = result[s.user_id] || { paid: 0, owed: 0 }
        result[s.user_id].owed += Number(s.amount)
      }
    }
    // settlements shift balances: from_user pays back, to_user receives
    for (const st of settlements.filter((x) => x.group_id === groupId)) {
      result[st.from_user_id] = result[st.from_user_id] || { paid: 0, owed: 0 }
      result[st.from_user_id].owed -= Number(st.amount)
      result[st.to_user_id] = result[st.to_user_id] || { paid: 0, owed: 0 }
      result[st.to_user_id].paid -= Number(st.amount)
    }
    return Object.entries(result).map(([user_id, v]) => ({ user_id, balance: v.paid - v.owed }))
  }

  const memberName = (userId: string) => members.find((m) => m.user_id === userId)?.full_name || 'Unknown'

  const openCreateGroupModal = () => {
    setEditingGroup(null)
    groupReset({ name: '', description: '' })
    setShowGroupModal(true)
  }
  const openEditGroupModal = (group: ExpenseGroup) => {
    setEditingGroup(group)
    groupReset({ name: group.name, description: group.description || '' })
    setShowGroupModal(true)
  }
  const openSettlementModal = (group: ExpenseGroup) => {
    setSelectedGroup(group)
    settlementReset({
      from_user_id: '',
      to_user_id: '',
      amount: 0,
      payment_method: 'cash',
      reference: '',
      notes: '',
    })
    setShowSettlementModal(true)
  }
  const openBalancesModal = (group: ExpenseGroup) => {
    setSelectedGroup(group)
    setShowBalancesModal(true)
  }

  const onGroupSubmit = async (data: GroupForm) => {
    if (!business) return
    try {
      if (editingGroup) {
        await supabase
          .from('expense_groups')
          .update({ ...data, updated_at: new Date().toISOString() })
          .eq('id', editingGroup.id)
          .throwOnError()
      } else {
        const { data: authData } = await supabase.auth.getUser()
        await supabase
          .from('expense_groups')
          .insert({ ...data, business_id: business.id, created_by: authData.user!.id })
          .throwOnError()
      }
      fetchData()
      setShowGroupModal(false)
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Save group error:', error)
    }
  }

  const onSettlementSubmit = async (data: SettlementForm) => {
    if (!selectedGroup || !business) return
    try {
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/settle-wallet`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify({ group_id: selectedGroup.id, ...data }),
      })
      const result = await response.json()
      if (!response.ok) {
        toast.error(result.error || 'Settlement failed')
        throw new Error(result.error)
      }
      toast.success('Settlement recorded')
      fetchData()
      setShowSettlementModal(false)
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Settlement error:', error)
    }
  }

  const handleDeleteGroup = async (group: ExpenseGroup) => {
    if (!confirm('Delete this wallet group?')) return
    try {
      await supabase.from('expense_groups').delete().eq('id', group.id).throwOnError()
      toast.success('Wallet deleted')
      fetchData()
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Delete group error:', error)
    }
  }

  const openMembersModal = (group: ExpenseGroup) => {
    setSelectedGroup(group)
    setAddMemberProfileId('')
    setShowMembersModal(true)
  }

  const handleAddMember = async () => {
    if (!selectedGroup || !addMemberProfileId) return
    const profile = members.find((m) => m.id === addMemberProfileId)
    if (!profile) return
    const { data: added, error } = await supabase
      .from('expense_group_members')
      .insert({
        group_id: selectedGroup.id,
        user_id: profile.user_id,
        profile_id: profile.id,
      })
      .select('*,profile:profiles(*)')
      .single()
    if (error) {
      toast.error(error.message)
      return
    }
    toast.success('Member added')
    setAddMemberProfileId('')
    fetchData()
    setSelectedGroup((prev) => (prev ? { ...prev, members: [...(prev.members || []), added] } : prev))
  }

  const handleRemoveMember = async (member: any) => {
    if (!selectedGroup) return
    const { error } = await supabase
      .from('expense_group_members')
      .delete()
      .eq('group_id', selectedGroup.id)
      .eq('profile_id', member.profile_id)
    if (error) {
      toast.error(error.message)
      return
    }
    toast.success('Member removed')
    fetchData()
    setSelectedGroup((prev) =>
      prev
        ? { ...prev, members: (prev.members || []).filter((m) => m.profile_id !== member.profile_id) }
        : prev,
    )
  }

  const filteredGroups = groups.filter((g) => g.name.toLowerCase().includes(search.toLowerCase()))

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
          <h1 className="text-2xl font-bold text-gray-900">Group Wallets</h1>
          <p className="text-gray-500">Manage shared expense wallets</p>
        </div>
        <Button onClick={openCreateGroupModal}>
          <Plus className="h-4 w-4 mr-2" /> Create Wallet
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Wallets</CardTitle>
        </CardHeader>
        <CardContent>
          <Input
            placeholder="Search wallets..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="mb-4 max-w-xs"
          />
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Wallet</TableHead>
                <TableHead>Members</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredGroups.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-gray-500 py-8">
                    No wallets
                  </TableCell>
                </TableRow>
              ) : (
                filteredGroups.map((group) => (
                  <TableRow key={group.id}>
                    <TableCell className="font-medium">{group.name}</TableCell>
                    <TableCell>{group.members?.length || 0} members</TableCell>
                    <TableCell>{formatDate(group.created_at)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={() => openBalancesModal(group)}>
                          Balances
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => openSettlementModal(group)}>
                          <ArrowRightLeft className="h-4 w-4 mr-1" /> Settle
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => openMembersModal(group)}>
                          <UserPlus className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => openEditGroupModal(group)}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteGroup(group)}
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
        open={showGroupModal}
        onOpenChange={setShowGroupModal}
        title={editingGroup ? 'Edit Wallet' : 'Create Wallet'}
      >
        <form onSubmit={groupHandleSubmit(onGroupSubmit)} className="space-y-4">
          <Input label="Name" {...groupRegister('name')} error={groupErrors.name?.message} />
          <Input label="Description" {...groupRegister('description')} />
          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button type="button" variant="outline" onClick={() => setShowGroupModal(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingGroup ? 'Update' : 'Create'}</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={showSettlementModal}
        onOpenChange={setShowSettlementModal}
        title="Record Settlement"
        size="sm"
      >
        <form onSubmit={settlementHandleSubmit(onSettlementSubmit)} className="space-y-4">
          <p className="text-sm text-gray-600">
            Wallet: <strong>{selectedGroup?.name}</strong>
          </p>
          <div className="grid grid-cols-2 gap-4">
            <Select
              label="From"
              {...settlementRegister('from_user_id')}
              placeholder="Choose a member"
              options={members
                .filter((m) => selectedGroup?.members?.some((g) => g.user_id === m.user_id))
                .map((m) => ({ value: m.user_id, label: m.full_name }))}
            />
            <Select
              label="To"
              {...settlementRegister('to_user_id')}
              placeholder="Choose a member"
              options={members
                .filter((m) => selectedGroup?.members?.some((g) => g.user_id === m.user_id))
                .map((m) => ({ value: m.user_id, label: m.full_name }))}
            />
          </div>
          <Input
            label="Amount"
            type="number"
            step="0.01"
            {...settlementRegister('amount', { valueAsNumber: true })}
          />
          <Select
            label="Method"
            {...settlementRegister('payment_method')}
            options={[
              { value: 'upi', label: 'UPI' },
              { value: 'cash', label: 'Cash' },
              { value: 'bank_transfer', label: 'Bank Transfer' },
              { value: 'card', label: 'Card' },
              { value: 'other', label: 'Other' },
            ]}
          />
          <Input label="Reference" {...settlementRegister('reference')} placeholder="Transaction ID" />
          <Input label="Notes" {...settlementRegister('notes')} />
          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button type="button" variant="outline" onClick={() => setShowSettlementModal(false)}>
              Cancel
            </Button>
            <Button type="submit">
              <DollarSign className="h-4 w-4 mr-2" /> Record Settlement
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={showMembersModal}
        onOpenChange={setShowMembersModal}
        title={`Members — ${selectedGroup?.name || ''}`}
        size="md"
      >
        <div className="space-y-4">
          <div className="space-y-2">
            {(selectedGroup?.members || []).length === 0 && (
              <p className="text-sm text-gray-500">No members yet.</p>
            )}
            {(selectedGroup?.members || []).map((m: any) => (
              <div key={m.profile_id} className="flex items-center justify-between p-2 border rounded-lg">
                <span className="text-sm font-medium">{m.profile?.full_name || 'Unknown'}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleRemoveMember(m)}
                  className="text-red-600"
                >
                  <UserMinus className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Select
              value={addMemberProfileId}
              onChange={(e) => setAddMemberProfileId(e.target.value)}
              options={[
                { value: '', label: 'Select a member to add' },
                ...members
                  .filter((m) => !(selectedGroup?.members || []).some((gm: any) => gm.profile_id === m.id))
                  .map((m) => ({ value: m.id, label: m.full_name })),
              ]}
            />
            <Button type="button" onClick={handleAddMember} disabled={!addMemberProfileId}>
              <UserPlus className="h-4 w-4 mr-1" /> Add
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={showBalancesModal}
        onOpenChange={setShowBalancesModal}
        title={`Balances — ${selectedGroup?.name || ''}`}
        size="md"
      >
        <div className="space-y-2">
          {computeBalances(selectedGroup?.id || '').length === 0 && (
            <p className="text-sm text-gray-500">No expenses in this wallet yet.</p>
          )}
          {computeBalances(selectedGroup?.id || '').map((b) => (
            <div key={b.user_id} className="flex items-center justify-between p-2 border rounded-lg">
              <span className="text-sm font-medium">{memberName(b.user_id)}</span>
              {b.balance > 0 ? (
                <span className="text-sm font-semibold text-green-600">
                  is owed {formatCurrency(b.balance)}
                </span>
              ) : b.balance < 0 ? (
                <span className="text-sm font-semibold text-red-600">
                  owes {formatCurrency(Math.abs(b.balance))}
                </span>
              ) : (
                <span className="text-sm text-gray-500">settled up</span>
              )}
            </div>
          ))}
        </div>
      </Modal>
    </div>
  )
}

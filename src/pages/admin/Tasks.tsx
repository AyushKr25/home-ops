import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/Table'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { formatDate, getPriorityBadgeClass, getStatusBadgeClass } from '@/lib/utils'
import { Task } from '@/types'
import { zodResolver } from '@hookform/resolvers/zod'
import { Edit, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

const taskSchema = z.object({
  title: z.string().min(2, 'Title required'),
  description: z.string().optional(),
  status: z.enum(['todo', 'in_progress', 'blocked', 'completed']),
  priority: z.enum(['low', 'medium', 'high', 'urgent']),
  assignee_id: z.string().optional(),
  due_date: z.string().optional(),
  category: z.string().optional(),
  related_type: z.string().optional(),
  related_id: z.string().optional(),
})

type TaskForm = z.infer<typeof taskSchema>

export function AdminTasks() {
  const { business } = useAuth()
  const [tasks, setTasks] = useState<Task[]>([])
  const [members, setMembers] = useState<Array<{ id: string; full_name: string }>>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [priorityFilter, setPriorityFilter] = useState<string>('all')
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all')

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<TaskForm>({
    resolver: zodResolver(taskSchema),
    defaultValues: {
      title: '',
      description: '',
      status: 'todo',
      priority: 'medium',
      assignee_id: '',
      due_date: '',
      category: '',
      related_type: '',
      related_id: '',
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
      const [tasksRes, membersRes] = await Promise.all([
        supabase
          .from('tasks')
          .select('*')
          .eq('business_id', business.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('profiles')
          .select('id:user_id, full_name')
          .in('role', ['worker', 'business_admin'])
          .eq('business_id', business.id),
      ])
      if (tasksRes.error) throw tasksRes.error
      if (membersRes.error) throw membersRes.error
      setTasks(tasksRes.data || [])
      setMembers(membersRes.data || [])
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Fetch tasks error:', error)
    } finally {
      setLoading(false)
    }
  }

  const openCreateModal = () => {
    setEditingTask(null)
    reset({
      title: '',
      description: '',
      status: 'todo',
      priority: 'medium',
      assignee_id: '',
      due_date: '',
      category: '',
      related_type: '',
      related_id: '',
    })
    setShowModal(true)
  }
  const openEditModal = (task: Task) => {
    setEditingTask(task)
    reset({
      title: task.title,
      description: task.description || '',
      status: task.status,
      priority: task.priority,
      assignee_id: task.assignee_id || '',
      due_date: task.due_date ? task.due_date.split('T')[0] : '',
      category: task.category || '',
      related_type: task.related_type || '',
      related_id: task.related_id || '',
    })
    setShowModal(true)
  }

  const onSubmit = async (data: TaskForm) => {
    if (!business) return
    try {
      const payload = {
        ...data,
        assignee_id: data.assignee_id || null,
        related_id: data.related_id || null,
        due_date: data.due_date ? new Date(data.due_date).toISOString() : null,
        updated_at: new Date().toISOString(),
      }
      if (editingTask) {
        await supabase.from('tasks').update(payload).eq('id', editingTask.id).throwOnError()
      } else {
        const { data: authData } = await supabase.auth.getUser()
        await supabase
          .from('tasks')
          .insert({ ...payload, business_id: business.id, created_by: authData.user!.id })
          .throwOnError()
      }
      fetchData()
      setShowModal(false)
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Save task error:', error)
    }
  }

  const handleDelete = async (task: Task) => {
    if (!confirm('Delete this task?')) return
    try {
      await supabase.from('tasks').delete().eq('id', task.id).throwOnError()
      fetchData()
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Delete task error:', error)
    }
  }

  const filteredTasks = tasks.filter((t) => {
    const matchesSearch = t.title.toLowerCase().includes(search.toLowerCase())
    const matchesStatus = statusFilter === 'all' || t.status === statusFilter
    const matchesPriority = priorityFilter === 'all' || t.priority === priorityFilter
    const matchesAssignee = assigneeFilter === 'all' || t.assignee_id === assigneeFilter
    return matchesSearch && matchesStatus && matchesPriority && matchesAssignee
  })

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
          <h1 className="text-2xl font-bold text-gray-900">Tasks</h1>
          <p className="text-gray-500">Manage team tasks</p>
        </div>
        <Button onClick={openCreateModal}>
          <Plus className="h-4 w-4 mr-2" /> Add Task
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
            <Input placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} />
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All Status' },
                { value: 'todo', label: 'To Do' },
                { value: 'in_progress', label: 'In Progress' },
                { value: 'blocked', label: 'Blocked' },
                { value: 'completed', label: 'Completed' },
              ]}
            />
            <Select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All Priority' },
                { value: 'low', label: 'Low' },
                { value: 'medium', label: 'Medium' },
                { value: 'high', label: 'High' },
                { value: 'urgent', label: 'Urgent' },
              ]}
            />
            <Select
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All Assignees' },
                ...members.map((m) => ({ value: m.id, label: m.full_name })),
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
                <TableHead>Task</TableHead>
                <TableHead>Assignee</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Due Date</TableHead>
                <TableHead>Category</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredTasks.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-gray-500 py-8">
                    No tasks
                  </TableCell>
                </TableRow>
              ) : (
                filteredTasks.map((task) => (
                  <TableRow key={task.id}>
                    <TableCell className="font-medium">{task.title}</TableCell>
                    <TableCell>
                      {members.find((m) => m.id === task.assignee_id)?.full_name || 'Unassigned'}
                    </TableCell>
                    <TableCell>
                      <Badge className={getStatusBadgeClass(task.status)}>
                        {task.status.replace('_', ' ')}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge className={getPriorityBadgeClass(task.priority)}>{task.priority}</Badge>
                    </TableCell>
                    <TableCell>{task.due_date ? formatDate(task.due_date) : '—'}</TableCell>
                    <TableCell>{task.category || '—'}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button variant="ghost" size="sm" onClick={() => openEditModal(task)}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDelete(task)}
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
        title={editingTask ? 'Edit Task' : 'Add Task'}
        size="lg"
      >
        <form
          onSubmit={handleSubmit(onSubmit, () =>
            toast.error('Check the highlighted fields and complete all required values'),
          )}
          className="space-y-4"
        >
          <Input label="Title" {...register('title')} error={errors.title?.message} />
          <Input label="Description" {...register('description')} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Status"
              {...register('status')}
              options={[
                { value: 'todo', label: 'To Do' },
                { value: 'in_progress', label: 'In Progress' },
                { value: 'blocked', label: 'Blocked' },
                { value: 'completed', label: 'Completed' },
              ]}
            />
            <Select
              label="Priority"
              {...register('priority')}
              options={[
                { value: 'low', label: 'Low' },
                { value: 'medium', label: 'Medium' },
                { value: 'high', label: 'High' },
                { value: 'urgent', label: 'Urgent' },
              ]}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Assignee"
              {...register('assignee_id')}
              options={[
                { value: '', label: 'Unassigned' },
                ...members.map((m) => ({ value: m.id, label: m.full_name })),
              ]}
            />
            <Input label="Due Date" type="date" {...register('due_date')} />
          </div>
          <Input
            label="Category"
            {...register('category')}
            placeholder="e.g., Inventory, Booking, Maintenance"
          />
          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button type="button" variant="outline" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingTask ? 'Update' : 'Create'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

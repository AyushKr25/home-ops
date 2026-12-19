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
import { getStatusBadgeClass } from '@/lib/utils'
import { Worker } from '@/types'
import { zodResolver } from '@hookform/resolvers/zod'
import { format } from 'date-fns'
import { Edit, Plus, Star, User } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

const workerSchema = z.object({
  full_name: z.string().min(2, 'Name is required'),
  email: z.string().email('Valid email required'),
  password: z.string().optional(),
  phone: z.string().optional(),
  rating: z.number().min(0).max(5),
  status: z.enum(['available', 'busy', 'offline']),
  skills: z.string().optional(),
  bio: z.string().optional(),
})

type WorkerForm = z.infer<typeof workerSchema>

export function AdminWorkers() {
  const { business } = useAuth()
  const [workers, setWorkers] = useState<Worker[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingWorker, setEditingWorker] = useState<Worker | null>(null)
  const [search, setSearch] = useState('')

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
    setValue,
    watch,
  } = useForm<WorkerForm>({
    resolver: zodResolver(workerSchema),
    defaultValues: {
      full_name: '',
      email: '',
      phone: '',
      rating: 0,
      status: 'available',
      skills: '',
      bio: '',
    },
  })

  useEffect(() => {
    if (!business) return
    fetchWorkers()
  }, [business])

  const fetchWorkers = async () => {
    if (!business) return
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('workers')
        .select(
          `
          *,
          profile:profiles(full_name, email, phone, avatar_url)
        `,
        )
        .eq('business_id', business.id)
        .order('created_at', { ascending: false })
      if (error) throw error
      setWorkers(data || [])
    } catch (error) {
      console.error('Fetch workers error:', error)
    } finally {
      setLoading(false)
    }
  }

  const openCreateModal = () => {
    setEditingWorker(null)
    reset({
      full_name: '',
      email: '',
      phone: '',
      rating: 0,
      status: 'available',
      skills: '',
      bio: '',
    })
    setShowModal(true)
  }

  const openEditModal = (worker: Worker) => {
    setEditingWorker(worker)
    reset({
      full_name: worker.profile?.full_name || '',
      email: worker.profile?.email || '',
      phone: worker.profile?.phone || '',
      rating: worker.rating,
      status: worker.status,
      skills: worker.skills.join(', '),
      bio: worker.bio || '',
    })
    setShowModal(true)
  }

  const onSubmit = async (data: WorkerForm) => {
    if (!business) return
    try {
      if (editingWorker) {
        // Update worker
        const { error } = await supabase
          .from('workers')
          .update({
            rating: data.rating,
            status: data.status,
            skills: data.skills
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            bio: data.bio,
            updated_at: new Date().toISOString(),
          })
          .eq('id', editingWorker.id)
        if (error) throw error

        // Update profile
        await supabase
          .from('profiles')
          .update({
            full_name: data.full_name,
            phone: data.phone,
          })
          .eq('id', editingWorker.profile_id)
          .throwOnError()
      } else {
        // Create new worker via edge function (auth user + profile + membership + worker record need service role)
        const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-worker`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
          },
          body: JSON.stringify({
            email: data.email,
            password: data.password,
            full_name: data.full_name,
            phone: data.phone || null,
            rating: data.rating,
            status: data.status,
            skills: data.skills
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            bio: data.bio || null,
          }),
        })
        const result = await response.json()
        if (!response.ok) {
          toast.error(result.error || 'Failed to create worker')
          throw new Error(result.error)
        }
      }
      toast.success(editingWorker ? 'Worker updated' : 'Worker added successfully')
      fetchWorkers()
      setShowModal(false)
    } catch (error) {
      console.error('Save worker error:', error)
      toast.error('Failed to save worker')
    }
  }

  const handleDelete = async (worker: Worker) => {
    if (!confirm(worker.is_active ? 'Suspend this worker’s access?' : 'Restore this worker’s access?')) return
    const { error } = await supabase
      .from('workers')
      .update({ is_active: !worker.is_active })
      .eq('id', worker.id)
    if (error) return toast.error(error.message)
    toast.success(worker.is_active ? 'Worker suspended' : 'Worker restored')
    fetchWorkers()
  }

  const filteredWorkers = workers.filter(
    (w) =>
      w.profile?.full_name.toLowerCase().includes(search.toLowerCase()) ||
      w.profile?.email.toLowerCase().includes(search.toLowerCase()),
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
          <h1 className="text-2xl font-bold text-gray-900">Workers</h1>
          <p className="text-gray-500">Manage your team members</p>
        </div>
        <Button onClick={openCreateModal}>
          <Plus className="h-4 w-4 mr-2" />
          Add Worker
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Workers List</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="mb-4">
            <Input
              placeholder="Search workers..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="max-w-xs"
            />
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Worker</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Rating</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Skills</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredWorkers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-gray-500 py-8">
                    No workers found
                  </TableCell>
                </TableRow>
              ) : (
                filteredWorkers.map((worker) => (
                  <TableRow key={worker.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-primary-100 flex items-center justify-center">
                          <User className="h-5 w-5 text-primary-700" />
                        </div>
                        <div>
                          <div className="font-medium">{worker.profile?.full_name}</div>
                          <div className="text-xs text-gray-500">ID: {worker.id.slice(0, 8)}...</div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div>{worker.profile?.email}</div>
                      <div className="text-xs text-gray-500">{worker.profile?.phone || '—'}</div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Star className="h-4 w-4 text-yellow-500 fill-current" />
                        <span className="font-medium">{worker.rating.toFixed(1)}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge className={getStatusBadgeClass(worker.status)}>
                        {worker.is_active ? worker.status : 'suspended'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {worker.skills.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {worker.skills.slice(0, 3).map((skill) => (
                            <Badge key={skill} variant="outline" className="text-xs">
                              {skill}
                            </Badge>
                          ))}
                          {worker.skills.length > 3 && (
                            <Badge variant="outline" className="text-xs">
                              +{worker.skills.length - 3} more
                            </Badge>
                          )}
                        </div>
                      ) : (
                        <span className="text-gray-400 text-sm">No skills</span>
                      )}
                    </TableCell>
                    <TableCell>{format(new Date(worker.created_at), 'MMM d, yyyy')}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button variant="ghost" size="sm" onClick={() => openEditModal(worker)}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDelete(worker)}
                          className="text-red-600 hover:text-red-700"
                        >
                          {worker.is_active ? 'Suspend' : 'Restore'}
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
        title={editingWorker ? 'Edit Worker' : 'Add Worker'}
        size="lg"
      >
        <form
          onSubmit={handleSubmit(onSubmit, () =>
            toast.error('Check the highlighted fields and complete all required values'),
          )}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Full Name" {...register('full_name')} error={errors.full_name?.message} />
            <Input
              label="Email"
              readOnly={!!editingWorker}
              type="email"
              {...register('email')}
              error={errors.email?.message}
            />
          </div>
          {!editingWorker && (
            <Input
              type="password"
              label="Initial password"
              placeholder="At least 12 characters"
              autoComplete="new-password"
              minLength={12}
              required
              {...register('password')}
            />
          )}
          <Input label="Phone" {...register('phone')} error={errors.phone?.message} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Rating"
              type="number"
              step="0.1"
              min="0"
              max="5"
              {...register('rating', { valueAsNumber: true })}
              error={errors.rating?.message}
            />
            <Select
              label="Status"
              {...register('status')}
              options={[
                { value: 'available', label: 'Available' },
                { value: 'busy', label: 'Busy' },
                { value: 'offline', label: 'Offline' },
              ]}
            />
          </div>
          <Input
            label="Skills (comma separated)"
            {...register('skills')}
            placeholder="Cleaning, Deep Cleaning, Kitchen"
          />
          <Input label="Bio" {...register('bio')} placeholder="Brief description..." />
          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button type="button" variant="outline" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingWorker ? 'Update' : 'Create'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

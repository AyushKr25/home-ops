import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'
import { toast } from '@/components/ui/Toast'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { zodResolver } from '@hookform/resolvers/zod'
import { Building, Clock, Save } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

const settingsSchema = z.object({
  name: z.string().min(2, 'Name required'),
  description: z.string().optional(),
  address: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email('Invalid email').optional().or(z.literal('')),
  timezone: z.string().min(1, 'Timezone required'),
  working_hours: z.object({
    monday: z.object({
      is_working: z.boolean(),
      start_time: z.string().nullable(),
      end_time: z.string().nullable(),
      break_start: z.string().nullable(),
      break_end: z.string().nullable(),
    }),
    tuesday: z.object({
      is_working: z.boolean(),
      start_time: z.string().nullable(),
      end_time: z.string().nullable(),
      break_start: z.string().nullable(),
      break_end: z.string().nullable(),
    }),
    wednesday: z.object({
      is_working: z.boolean(),
      start_time: z.string().nullable(),
      end_time: z.string().nullable(),
      break_start: z.string().nullable(),
      break_end: z.string().nullable(),
    }),
    thursday: z.object({
      is_working: z.boolean(),
      start_time: z.string().nullable(),
      end_time: z.string().nullable(),
      break_start: z.string().nullable(),
      break_end: z.string().nullable(),
    }),
    friday: z.object({
      is_working: z.boolean(),
      start_time: z.string().nullable(),
      end_time: z.string().nullable(),
      break_start: z.string().nullable(),
      break_end: z.string().nullable(),
    }),
    saturday: z.object({
      is_working: z.boolean(),
      start_time: z.string().nullable(),
      end_time: z.string().nullable(),
      break_start: z.string().nullable(),
      break_end: z.string().nullable(),
    }),
    sunday: z.object({
      is_working: z.boolean(),
      start_time: z.string().nullable(),
      end_time: z.string().nullable(),
      break_start: z.string().nullable(),
      break_end: z.string().nullable(),
    }),
  }),
})

type SettingsForm = z.infer<typeof settingsSchema>

const dayLabels = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const dayKeys = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const

export function AdminSettings() {
  const { business, refreshSession } = useAuth()
  const [loading, setLoading] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
    setValue,
    watch,
    control,
  } = useForm<SettingsForm>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      name: business?.name || '',
      description: business?.description || '',
      address: business?.address || '',
      phone: business?.phone || '',
      email: business?.email || '',
      timezone: business?.timezone || 'Asia/Kolkata',
      working_hours: business?.working_hours || {
        monday: {
          is_working: true,
          start_time: '09:00',
          end_time: '18:00',
          break_start: '13:00',
          break_end: '14:00',
        },
        tuesday: {
          is_working: true,
          start_time: '09:00',
          end_time: '18:00',
          break_start: '13:00',
          break_end: '14:00',
        },
        wednesday: {
          is_working: true,
          start_time: '09:00',
          end_time: '18:00',
          break_start: '13:00',
          break_end: '14:00',
        },
        thursday: {
          is_working: true,
          start_time: '09:00',
          end_time: '18:00',
          break_start: '13:00',
          break_end: '14:00',
        },
        friday: {
          is_working: true,
          start_time: '09:00',
          end_time: '18:00',
          break_start: '13:00',
          break_end: '14:00',
        },
        saturday: {
          is_working: true,
          start_time: '09:00',
          end_time: '14:00',
          break_start: null,
          break_end: null,
        },
        sunday: { is_working: false, start_time: null, end_time: null, break_start: null, break_end: null },
      },
    },
  })

  const onSubmit = async (data: SettingsForm) => {
    if (!business) return
    setLoading(true)
    try {
      await supabase
        .from('businesses')
        .update({ ...data, updated_at: new Date().toISOString() })
        .eq('id', business.id)
        .throwOnError()
      await refreshSession()
      toast.success('Settings saved successfully')
    } catch (error) {
      toast.error((error as Error).message || 'Unable to save changes')
      console.error('Save settings error:', error)
      toast.error('Failed to save settings')
    } finally {
      setLoading(false)
    }
  }

  const renderDaySchedule = (dayKey: (typeof dayKeys)[number], label: string) => {
    const hours = watch(`working_hours.${dayKey}`)
    return (
      <div key={dayKey} className="flex flex-wrap items-center gap-4 p-3 bg-gray-50 rounded-lg">
        <div className="flex items-center gap-2 w-24">
          <Label className="text-sm font-medium">{label}</Label>
          <input
            type="checkbox"
            {...register(`working_hours.${dayKey}.is_working`)}
            className="h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
          />
        </div>
        {hours?.is_working && (
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="flex items-center gap-1">
              <span className="text-xs text-gray-500">Start</span>
              <input
                type="time"
                {...register(`working_hours.${dayKey}.start_time`)}
                className="w-24 px-2 py-1 text-sm border rounded"
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-xs text-gray-500">End</span>
              <input
                type="time"
                {...register(`working_hours.${dayKey}.end_time`)}
                className="w-24 px-2 py-1 text-sm border rounded"
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-xs text-gray-500">Break</span>
              <input
                type="time"
                {...register(`working_hours.${dayKey}.break_start`)}
                className="w-24 px-2 py-1 text-sm border rounded"
                placeholder="Start"
              />
              <span className="text-xs">-</span>
              <input
                type="time"
                {...register(`working_hours.${dayKey}.break_end`)}
                className="w-24 px-2 py-1 text-sm border rounded"
                placeholder="End"
              />
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
        <p className="text-gray-500">Configure your business settings</p>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit, () =>
          toast.error('Check the highlighted fields and complete all required values'),
        )}
        className="space-y-6"
      >
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building className="h-5 w-5" /> Business Information
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="name">Business Name</Label>
                <Input id="name" {...register('name')} error={errors.name?.message} />
              </div>
              <div>
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" {...register('email')} error={errors.email?.message} />
              </div>
            </div>
            <div>
              <Label htmlFor="phone">Phone</Label>
              <Input id="phone" {...register('phone')} error={errors.phone?.message} />
            </div>
            <div>
              <Label htmlFor="address">Address</Label>
              <Input
                id="address"
                {...register('address')}
                error={errors.address?.message}
                placeholder="123 Main St, City, State"
              />
            </div>
            <div>
              <Label htmlFor="description">Description</Label>
              <Input
                id="description"
                {...register('description')}
                placeholder="Brief description of your business"
              />
            </div>
            <div>
              <Label htmlFor="timezone">Timezone</Label>
              <Input id="timezone" {...register('timezone')} error={errors.timezone?.message} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5" /> Working Hours
            </CardTitle>
            <CardDescription>Set your business operating hours for booking availability</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {dayKeys.map((dayKey, i) => renderDaySchedule(dayKey, dayLabels[i]))}
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" loading={loading}>
            <Save className="h-4 w-4 mr-2" /> Save Settings
          </Button>
        </div>
      </form>
    </div>
  )
}

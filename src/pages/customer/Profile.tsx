import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'
import { toast } from '@/components/ui/Toast'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { zodResolver } from '@hookform/resolvers/zod'
import { Lock, Save, User } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

const profileSchema = z.object({
  full_name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Invalid email address'),
  phone: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  pincode: z.string().optional(),
})

type ProfileForm = z.infer<typeof profileSchema>

const passwordSchema = z
  .object({
    current_password: z.string().min(1, 'Current password required'),
    new_password: z.string().min(12, 'New password must be at least 12 characters'),
    confirm_password: z.string(),
  })
  .refine((data) => data.new_password === data.confirm_password, {
    message: 'Passwords do not match',
    path: ['confirm_password'],
  })

type PasswordForm = z.infer<typeof passwordSchema>

export function CustomerProfile() {
  const { membership, user, refreshSession } = useAuth()
  const [saving, setSaving] = useState(false)
  const [changingPassword, setChangingPassword] = useState(false)

  const {
    register: profileRegister,
    handleSubmit: profileHandleSubmit,
    formState: { errors: profileErrors },
    reset: profileReset,
  } = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: { full_name: '', email: '', phone: '', address: '', city: '', state: '', pincode: '' },
  })

  const {
    register: passwordRegister,
    handleSubmit: passwordHandleSubmit,
    formState: { errors: passwordErrors },
    reset: passwordReset,
  } = useForm<PasswordForm>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { current_password: '', new_password: '', confirm_password: '' },
  })

  const loadProfile = async () => {
    if (!membership) return
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', membership.profile_id)
      .single()
    const { data: customer } = await supabase
      .from('customers')
      .select('*')
      .eq('profile_id', membership.profile_id)
      .single()
    if (profile) {
      profileReset({
        full_name: profile.full_name,
        email: profile.email,
        phone: profile.phone || '',
        address: customer?.address || '',
        city: customer?.city || '',
        state: customer?.state || '',
        pincode: customer?.pincode || '',
      })
    }
  }

  const onProfileSubmit = async (data: ProfileForm) => {
    if (!membership) return
    setSaving(true)
    try {
      await supabase
        .from('profiles')
        .update({ full_name: data.full_name, phone: data.phone, updated_at: new Date().toISOString() })
        .eq('id', membership.profile_id)
        .throwOnError()
      await supabase
        .from('customers')
        .update({
          address: data.address,
          city: data.city,
          state: data.state,
          pincode: data.pincode,
          updated_at: new Date().toISOString(),
        })
        .eq('profile_id', membership.profile_id)
        .throwOnError()
      await refreshSession()
      toast.success('Profile updated successfully')
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Update profile error:', error)
      toast.error('Failed to update profile')
    } finally {
      setSaving(false)
    }
  }

  const onPasswordSubmit = async (data: PasswordForm) => {
    setChangingPassword(true)
    try {
      const check = await supabase.auth.signInWithPassword({
        email: user.email,
        password: data.current_password,
      })
      if (check.error) return void toast.error('Current password is incorrect')
      const { error } = await supabase.auth.updateUser({ password: data.new_password })
      if (error) throw error
      toast.success('Password changed successfully')
      passwordReset()
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Change password error:', error)
      toast.error('Failed to change password')
    } finally {
      setChangingPassword(false)
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Profile Settings</h1>
        <p className="text-gray-500">Manage your account information</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5" /> Profile Information
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={profileHandleSubmit(onProfileSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="full_name">Full Name</Label>
                <Input
                  id="full_name"
                  {...profileRegister('full_name')}
                  error={profileErrors.full_name?.message}
                />
              </div>
              <div>
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  readOnly
                  type="email"
                  {...profileRegister('email')}
                  error={profileErrors.email?.message}
                />
              </div>
            </div>
            <div>
              <Label htmlFor="phone">Phone</Label>
              <Input
                id="phone"
                {...profileRegister('phone')}
                error={profileErrors.phone?.message}
                placeholder="+91 98765 43210"
              />
            </div>
            <div className="space-y-4">
              <Label>Address</Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="address">Street Address</Label>
                  <Input id="address" {...profileRegister('address')} placeholder="123 Main Street" />
                </div>
                <div>
                  <Label htmlFor="city">City</Label>
                  <Input id="city" {...profileRegister('city')} placeholder="Bangalore" />
                </div>
                <div>
                  <Label htmlFor="state">State</Label>
                  <Input id="state" {...profileRegister('state')} placeholder="Karnataka" />
                </div>
                <div>
                  <Label htmlFor="pincode">Pincode</Label>
                  <Input id="pincode" {...profileRegister('pincode')} placeholder="560001" />
                </div>
              </div>
            </div>
            <div className="pt-4 border-t">
              <Button type="submit" loading={saving}>
                <Save className="h-4 w-4 mr-2" /> Save Changes
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lock className="h-5 w-5" /> Change Password
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={passwordHandleSubmit(onPasswordSubmit)} className="space-y-4">
            <div>
              <Label htmlFor="current_password">Current Password</Label>
              <Input
                id="current_password"
                type="password"
                {...passwordRegister('current_password')}
                error={passwordErrors.current_password?.message}
              />
            </div>
            <div>
              <Label htmlFor="new_password">New Password</Label>
              <Input
                id="new_password"
                type="password"
                {...passwordRegister('new_password')}
                error={passwordErrors.new_password?.message}
              />
            </div>
            <div>
              <Label htmlFor="confirm_password">Confirm New Password</Label>
              <Input
                id="confirm_password"
                type="password"
                {...passwordRegister('confirm_password')}
                error={passwordErrors.confirm_password?.message}
              />
            </div>
            <div className="pt-4 border-t">
              <Button type="submit" loading={changingPassword}>
                <Lock className="h-4 w-4 mr-2" /> Update Password
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

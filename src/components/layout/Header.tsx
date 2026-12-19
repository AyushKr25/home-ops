import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { Bell, KeyRound, LogOut, Menu, MessageCircle, Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'

export function Header({
  onMenuClick,
  onAIClick,
  title,
}: {
  onMenuClick: () => void
  onAIClick: () => void
  title: string
}) {
  const { user, signOut, role } = useAuth()
  const [dark, setDark] = useState(localStorage.getItem('darkMode') === 'true')
  const [panel, setPanel] = useState('')
  const [notices, setNotices] = useState<{ id: string; title: string; message: string; is_read: boolean }[]>(
    [],
  )
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('darkMode', String(dark))
  }, [dark])
  useEffect(() => {
    let mounted = true
    const load = async () => {
      const { data } = await supabase
        .from('notifications')
        .select('id,title,message,is_read')
        .eq('user_id', user.user_id)
        .order('created_at', { ascending: false })
        .limit(30)
      if (mounted && data) setNotices(data)
    }
    load()
    const interval = setInterval(load, 60000)
    return () => {
      mounted = false
      clearInterval(interval)
    }
  }, [user.user_id])
  async function markRead() {
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', user.user_id)
    if (error) return toast.error(error.message)
    setNotices(notices.map((n) => ({ ...n, is_read: true })))
  }
  return (
    <header className="workspace-header sticky top-0 z-30 flex items-center px-4 sm:px-8 h-16 border-b bg-white">
      <button className="lg:hidden mr-3" onClick={onMenuClick} aria-label="Open menu">
        <Menu size={22} />
      </button>
      <span className="text-sm text-gray-600 truncate">{title}</span>
      <div className="ml-auto flex items-center gap-2 sm:gap-4">
        <button
          className="flex gap-2 items-center text-primary-600 text-sm font-medium"
          aria-label="Ask HomeOps"
          onClick={onAIClick}
        >
          <MessageCircle size={19} />
          <span className="hidden sm:inline">Ask HomeOps</span>
        </button>
        <button onClick={() => setDark(!dark)} aria-label="Switch theme">
          {dark ? <Sun size={19} /> : <Moon size={19} />}
        </button>
        <button aria-label="Notifications" className="relative" onClick={() => setPanel('Notifications')}>
          <Bell size={19} />
          {notices.some((n) => !n.is_read) && (
            <span className="absolute top-2 right-1 rounded-full bg-orange-600 size-2" />
          )}
        </button>
        <button
          aria-label="Account"
          onClick={() => setPanel('Account')}
          className="flex items-center gap-2 text-sm font-medium"
        >
          <span className="grid place-items-center rounded-full bg-primary-100 text-primary-800 size-9">
            {user.full_name
              .split(' ')
              .map((n) => n[0])
              .join('')
              .slice(0, 2)
              .toUpperCase()}
          </span>
          <span className="hidden md:block truncate max-w-44">{user.full_name}</span>
        </button>
      </div>
      <Modal open={!!panel} title={panel} onOpenChange={() => setPanel('')} size="sm">
        {panel === 'Notifications' ? (
          <div className="space-y-3">
            {notices.length === 0 && <p>No notifications yet.</p>}
            {notices.some((n) => !n.is_read) && (
              <Button variant="outline" onClick={markRead}>
                Mark all as read
              </Button>
            )}
            {notices.map((n) => (
              <div key={n.id} className="border-b pb-3 text-sm">
                <strong>{n.title}</strong>
                <p>{n.message}</p>
              </div>
            ))}
          </div>
        ) : panel === 'Change password' ? (
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault()
              const password = String(new FormData(e.currentTarget).get('password'))
              const { error } = await supabase.auth.updateUser({ password })
              if (error) return toast.error(error.message)
              toast.success('Password updated')
              setPanel('')
            }}
          >
            <Input
              required
              name="password"
              type="password"
              autoComplete="new-password"
              label="New password (12 or more characters)"
              minLength={12}
            />
            <Button>Save password</Button>
          </form>
        ) : (
          <div className="grid gap-4">
            <div className="break-all">{user.email}</div>
            {role === 'customer' && (
              <Link to="/customer/profile" onClick={() => setPanel('')}>
                Edit profile
              </Link>
            )}
            <Button variant="outline" onClick={() => setPanel('Change password')}>
              <KeyRound size={16} />
              Change password
            </Button>
            <Button onClick={() => signOut().catch(() => toast.error('Could not sign out'))}>
              <LogOut size={16} />
              Sign out
            </Button>
          </div>
        )}
      </Modal>
    </header>
  )
}

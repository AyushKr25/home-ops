import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { ArrowRight, Eye, EyeOff, LockKeyhole } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'

export function Login({ register = false }: { register?: boolean }) {
  const { signIn, signUp, problem } = useAuth()
  const [visible, show] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const [recovery, setRecovery] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const value = (name: string) => String(form.get(name) || '')
    setWaiting(true)
    setError('')
    setNotice('')
    try {
      const email = value('email').trim()
      if (recovery) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: location.origin + '/reset',
        })
        if (error) throw error
        setNotice(
          'Check your inbox for a reset link. Team members using a local login should contact their administrator.',
        )
        return
      }
      if (register && value('name').trim().length < 2) throw new Error('Enter your full name.')
      const { error } = register
        ? await signUp(email, value('password'), value('name'))
        : await signIn(email, value('password'))
      if (error) throw error
      if (register) setNotice('Check your email to confirm your account, then sign in.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to connect. Try again.')
    } finally {
      setWaiting(false)
    }
  }
  return (
    <main className="auth-page">
      <div className="auth-panel">
        <section className="auth-form">
          <div className="wordmark">
            <img width="36" height="36" src="/favicon.svg" alt="" />
            HomeOps
          </div>
          <h1>{recovery ? 'Reset password' : register ? 'Create an account' : 'Sign in'}</h1>
          <p>
            {recovery
              ? 'Enter your account email to request a reset link.'
              : register
                ? 'Book a home service and keep track of every visit.'
                : 'Access your bookings, schedule and invoices.'}
          </p>
          <form onSubmit={submit} className="space-y-5">
            {register && (
              <Input
                required
                name="name"
                label="Full name"
                autoComplete="name"
                maxLength={100}
                placeholder="Your name"
              />
            )}
            <Input
              required
              name="email"
              type="email"
              label="Email address"
              autoComplete="email"
              placeholder="you@example.com"
            />
            {!recovery && (
              <div className="relative">
                <Input
                  required
                  name="password"
                  label="Password"
                  type={visible ? 'text' : 'password'}
                  minLength={register ? 12 : 6}
                  autoComplete={register ? 'new-password' : 'current-password'}
                  className="pr-12"
                  placeholder={register ? 'At least 12 characters' : 'Enter your password'}
                />
                <button
                  type="button"
                  className="eye"
                  onClick={() => show(!visible)}
                  aria-label={visible ? 'Hide password' : 'Show password'}
                >
                  {visible ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
                {!register && (
                  <button
                    type="button"
                    className="forgot"
                    onClick={() => {
                      setRecovery(true)
                      setError('')
                    }}
                  >
                    Forgot password?
                  </button>
                )}
              </div>
            )}
            {(error || problem) && (
              <p role="alert" className="text-sm text-red-700">
                {error || problem}
              </p>
            )}
            {notice && (
              <p role="status" className="text-sm text-primary-700">
                {notice}
              </p>
            )}
            <Button className="w-full h-12 text-base" loading={waiting}>
              {recovery ? 'Email reset link' : register ? 'Create account' : 'Sign in'}
              <ArrowRight size={18} />
            </Button>
          </form>
          <div className="auth-switch">
            {recovery ? (
              <button
                onClick={() => {
                  setRecovery(false)
                  setNotice('')
                  setError('')
                }}
              >
                Back to sign in
              </button>
            ) : register ? (
              <>
                Already registered? <Link to="/login">Sign in</Link>
              </>
            ) : (
              <>
                New to HomeOps? <Link to="/register">Create an account</Link>
              </>
            )}
          </div>
        </section>
        <figure>
          <img
            src="/arrival.webp"
            fetchPriority="high"
            alt="A technician arriving at a sunlit house with a toolbox"
          />
        </figure>
      </div>
      <footer>
        <LockKeyhole size={14} /> Access is based on your account role
      </footer>
    </main>
  )
}

export function ResetPassword() {
  const [status, setStatus] = useState('')
  return (
    <main className="auth-page">
      <section className="auth-form bg-white rounded-xl">
        <h1>New password</h1>
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            const password = String(new FormData(e.currentTarget).get('password'))
            const { error } = await supabase.auth.updateUser({ password })
            setStatus(error ? error.message : 'Password updated. You can return to HomeOps.')
          }}
        >
          <Input
            required
            name="password"
            label="New password"
            type="password"
            autoComplete="new-password"
            minLength={12}
          />
          <Button className="mt-4">Update password</Button>
        </form>
        <p role="status">{status}</p>
        <Link to="/">Return to HomeOps</Link>
      </section>
    </main>
  )
}

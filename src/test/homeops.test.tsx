import { Sidebar } from '@/components/layout/Sidebar'
import { formatCurrency, formatTime } from '@/lib/utils'
import { Login } from '@/pages/auth/Login'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const signIn = vi.fn().mockResolvedValue({ error: new Error('Check your login') })
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ signIn }) }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
afterEach(cleanup)
describe('Account access', () => {
  it('keeps staff privileges off the public registration form', () => {
    render(
      <MemoryRouter>
        <Login register />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(screen.getByLabelText('Password')).toHaveAttribute('minlength', '12')
  })
  it('shows a recoverable sign-in error', async () => {
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    )
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'user@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'test-only-input' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Check your login'))
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled()
  })
  it.each(['customer', 'worker', 'admin'] as const)('routes %s links only into that workspace', (role) => {
    render(
      <MemoryRouter>
        <Sidebar isCollapsed={false} onToggle={() => {}} role={role} />
      </MemoryRouter>,
    )
    const links = screen.getByRole('navigation').querySelectorAll('a')
    expect(links.length).toBeGreaterThan(2)
    links.forEach((l) => expect(l.getAttribute('href')).toMatch(new RegExp('^/' + role + '(/|$)')))
  })
})
it('renders SQL clock times and rupees', () => {
  expect(formatTime('09:30:00')).toMatch(/9:30/)
  expect(formatCurrency(1500)).toContain('1,500')
})

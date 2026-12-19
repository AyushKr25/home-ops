import { cn } from '@/lib/utils'
import {
  BarChart3,
  Bot,
  Briefcase,
  Calendar,
  CheckSquare,
  ChevronDown,
  ClipboardList,
  CreditCard,
  DollarSign,
  FileText,
  LayoutDashboard,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Settings,
  ShoppingBag,
  User,
  Users,
  Wallet,
} from 'lucide-react'
import { useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'

interface SidebarProps {
  isCollapsed: boolean
  close?: () => void
  onToggle: () => void
  role: 'admin' | 'worker' | 'customer'
}

interface NavItem {
  label: string
  href?: string
  icon: React.ComponentType<{ className?: string }>
  children?: NavItem[]
}

const adminNavItems: NavItem[] = [
  { label: 'Dashboard', href: '/admin/dashboard', icon: LayoutDashboard },
  {
    label: 'Operations',
    icon: Briefcase,
    children: [
      { label: 'Bookings', href: '/admin/bookings', icon: Calendar },
      { label: 'Workers', href: '/admin/workers', icon: Users },
      { label: 'Services', href: '/admin/services', icon: Package },
      { label: 'Service Categories', href: '/admin/service-categories', icon: ClipboardList },
    ],
  },
  {
    label: 'Inventory & Sales',
    icon: ShoppingBag,
    children: [
      { label: 'Inventory', href: '/admin/inventory', icon: Package },
      { label: 'Inventory Categories', href: '/admin/inventory/categories', icon: ClipboardList },
      { label: 'Products', href: '/admin/products', icon: ShoppingBag },
      { label: 'Product Categories', href: '/admin/products/categories', icon: ClipboardList },
      { label: 'Sales', href: '/admin/sales', icon: DollarSign },
    ],
  },
  {
    label: 'Finance',
    icon: CreditCard,
    children: [
      { label: 'Invoices', href: '/admin/invoices', icon: FileText },
      { label: 'Payments', href: '/admin/payments', icon: CreditCard },
      { label: 'Expenses', href: '/admin/expenses', icon: Receipt },
      { label: 'Group Wallet', href: '/admin/wallets', icon: Wallet },
    ],
  },
  { label: 'Team', icon: Users, children: [{ label: 'Tasks', href: '/admin/tasks', icon: CheckSquare }] },
  {
    label: 'Reports & AI',
    icon: Bot,
    children: [
      { label: 'Analytics', href: '/admin/analytics', icon: BarChart3 },
      { label: 'AI Insights', href: '/admin/ai-insights', icon: Bot },
      { label: 'AI Assistant', href: '/admin/ai-assistant', icon: Bot },
    ],
  },
  { label: 'Settings', href: '/admin/settings', icon: Settings },
]

const workerNavItems: NavItem[] = [
  { label: 'Dashboard', href: '/worker', icon: LayoutDashboard },
  { label: 'My Bookings', href: '/worker/bookings', icon: Calendar },
  { label: 'Schedule', href: '/worker/schedule', icon: ClipboardList },
  { label: 'Tasks', href: '/worker/tasks', icon: CheckSquare },
  { label: 'Inventory', href: '/worker/inventory', icon: Package },
  { label: 'AI Assistant', href: '/worker/ai-assistant', icon: Bot },
]

const customerNavItems: NavItem[] = [
  { label: 'Dashboard', href: '/customer', icon: LayoutDashboard },
  { label: 'Services', href: '/customer/services', icon: Package },
  { label: 'Bookings', href: '/customer/bookings', icon: Calendar },
  { label: 'Invoices', href: '/customer/invoices', icon: FileText },
  { label: 'Profile', href: '/customer/profile', icon: User },
  { label: 'AI Assistant', href: '/customer/ai-assistant', icon: Bot },
]

export function Sidebar({ isCollapsed, onToggle, role, close }: SidebarProps) {
  const { pathname } = useLocation()
  const items = role === 'admin' ? adminNavItems : role === 'customer' ? customerNavItems : workerNavItems
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const link = (item: NavItem, nested = false) => (
    <NavLink
      key={item.href}
      end
      to={item.href!}
      title={item.label}
      onClick={close}
      className={({ isActive }) => cn('nav-row', nested && 'nested', isActive && 'current')}
    >
      <item.icon className="size-[18px] shrink-0" />
      {!isCollapsed && item.label}
    </NavLink>
  )
  return (
    <aside className={cn('side', isCollapsed && 'compact', close && 'drawer')} aria-label="Workspace">
      <div className="h-16 flex items-center px-4 justify-between">
        {!isCollapsed && (
          <NavLink className="wordmark" to="/" onClick={close}>
            <img src="/favicon.svg" width="30" alt="" />
            HomeOps
          </NavLink>
        )}
        <button
          onClick={onToggle}
          aria-label={close ? 'Close menu' : isCollapsed ? 'Expand navigation' : 'Collapse navigation'}
        >
          {isCollapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
        </button>
      </div>
      <nav className="p-3 flex-1 overflow-y-auto" aria-label="Main">
        {items.map((item) => {
          if (!item.children) return link(item)
          if (isCollapsed) return item.children.map((i) => link(i))
          const open =
            expanded[item.label] ??
            (item.children.some((c) => c.href === pathname) || ['Operations', 'Team'].includes(item.label))
          return (
            <div key={item.label}>
              <button
                className="nav-row"
                aria-expanded={open}
                onClick={() => setExpanded({ ...expanded, [item.label]: !open })}
              >
                <item.icon className="size-[18px]" />
                {item.label}
                <ChevronDown className={cn('ml-auto', open && 'rotate-180')} size={16} />
              </button>
              {open && item.children.map((i) => link(i, true))}
            </div>
          )
        })}
      </nav>
      {!isCollapsed && (
        <div className="text-sm p-5 border-t text-gray-600">
          {role === 'admin' ? 'Administrator' : role === 'worker' ? 'Worker' : 'Customer'} workspace
        </div>
      )}
    </aside>
  )
}

import { AIChatWidget } from '@/features/ai/components/AIChatWidget'
import { cn } from '@/lib/utils'
import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Header } from './Header'
import { Sidebar } from './Sidebar'

export function AdminLayout() {
  const location = useLocation()
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)
  const [showAIChat, setShowAIChat] = useState(false)

  useEffect(() => {
    setIsMobileSidebarOpen(false)
    window.scrollTo(0, 0)
  }, [location.pathname])
  const handleAIClick = () => setShowAIChat(true)

  const pageTitles: Record<string, string> = {
    '/admin/dashboard': 'Dashboard',
    '/admin/bookings': 'Bookings',
    '/admin/workers': 'Workers',
    '/admin/services': 'Services',
    '/admin/service-categories': 'Service Categories',
    '/admin/inventory': 'Inventory',
    '/admin/inventory/categories': 'Inventory Categories',
    '/admin/products': 'Products',
    '/admin/products/categories': 'Product Categories',
    '/admin/sales': 'Sales',
    '/admin/invoices': 'Invoices',
    '/admin/payments': 'Payments',
    '/admin/expenses': 'Expenses',
    '/admin/wallets': 'Group Wallet',
    '/admin/tasks': 'Tasks',
    '/admin/analytics': 'Analytics',
    '/admin/ai-insights': 'AI Insights',
    '/admin/ai-assistant': 'AI Assistant',
    '/admin/settings': 'Settings',
  }

  const currentTitle =
    pageTitles[location.pathname] ||
    pageTitles[location.pathname.slice(0, location.pathname.lastIndexOf('/') + 1)] ||
    'Details'

  return (
    <div className="min-h-screen bg-gray-50">
      <Sidebar
        isCollapsed={isSidebarCollapsed}
        onToggle={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        role="admin"
      />

      <div className={cn('transition-all duration-200', isSidebarCollapsed ? 'lg:pl-16' : 'lg:pl-64')}>
        <Header
          onMenuClick={() => setIsMobileSidebarOpen(true)}
          title={currentTitle}
          onAIClick={handleAIClick}
        />

        <main className="max-w-[1536px] mx-auto p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>

      {isMobileSidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setIsMobileSidebarOpen(false)} />
          <Sidebar
            close={() => setIsMobileSidebarOpen(false)}
            isCollapsed={false}
            onToggle={() => setIsMobileSidebarOpen(false)}
            role="admin"
          />
        </div>
      )}

      <AIChatWidget isOpen={showAIChat} onClose={() => setShowAIChat(false)} role="admin" />
    </div>
  )
}

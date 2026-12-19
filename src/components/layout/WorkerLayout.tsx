import { AIChatWidget } from '@/features/ai/components/AIChatWidget'
import { cn } from '@/lib/utils'
import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Header } from './Header'
import { Sidebar } from './Sidebar'

export function WorkerLayout() {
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
    '/worker': 'Dashboard',
    '/worker/bookings': 'My Bookings',
    '/worker/bookings/': 'Booking Details',
    '/worker/schedule': 'Schedule',
    '/worker/tasks': 'Tasks',
    '/worker/inventory': 'Inventory',
    '/worker/ai-assistant': 'AI Assistant',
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
        role="worker"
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
            role="worker"
          />
        </div>
      )}

      <AIChatWidget isOpen={showAIChat} onClose={() => setShowAIChat(false)} role="worker" />
    </div>
  )
}

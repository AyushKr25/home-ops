import { AdminLayout } from '@/components/layout/AdminLayout'
import { CustomerLayout } from '@/components/layout/CustomerLayout'
import { WorkerLayout } from '@/components/layout/WorkerLayout'
import { LoadingScreen } from '@/components/LoadingScreen'
import { Toaster } from '@/components/ui/Toast'
import { AuthProvider, useAuth } from '@/hooks/useAuth'
import { queryClient } from '@/lib/queryClient'
import { Login, ResetPassword } from '@/pages/auth/Login'
import { Register } from '@/pages/auth/Register'
import { Unauthorized } from '@/pages/Unauthorized'
import { QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
const AdminDashboard = lazy(() =>
  import('@/pages/admin/Dashboard').then((m) => ({ default: m.AdminDashboard })),
)
const AdminBookings = lazy(() => import('@/pages/admin/Bookings').then((m) => ({ default: m.AdminBookings })))
const AdminWorkers = lazy(() => import('@/pages/admin/Workers').then((m) => ({ default: m.AdminWorkers })))
const AdminServices = lazy(() => import('@/pages/admin/Services').then((m) => ({ default: m.AdminServices })))
const AdminServiceCategories = lazy(() =>
  import('@/pages/admin/ServiceCategories').then((m) => ({ default: m.AdminServiceCategories })),
)
const AdminInventory = lazy(() =>
  import('@/pages/admin/Inventory').then((m) => ({ default: m.AdminInventory })),
)
const AdminInventoryCategories = lazy(() =>
  import('@/pages/admin/InventoryCategories').then((m) => ({ default: m.AdminInventoryCategories })),
)
const AdminProducts = lazy(() => import('@/pages/admin/Products').then((m) => ({ default: m.AdminProducts })))
const AdminProductCategories = lazy(() =>
  import('@/pages/admin/ProductCategories').then((m) => ({ default: m.AdminProductCategories })),
)
const AdminSales = lazy(() => import('@/pages/admin/Sales').then((m) => ({ default: m.AdminSales })))
const AdminInvoices = lazy(() => import('@/pages/admin/Invoices').then((m) => ({ default: m.AdminInvoices })))
const AdminPayments = lazy(() => import('@/pages/admin/Payments').then((m) => ({ default: m.AdminPayments })))
const AdminExpenses = lazy(() => import('@/pages/admin/Expenses').then((m) => ({ default: m.AdminExpenses })))
const AdminWallets = lazy(() => import('@/pages/admin/Wallets').then((m) => ({ default: m.AdminWallets })))
const AdminTasks = lazy(() => import('@/pages/admin/Tasks').then((m) => ({ default: m.AdminTasks })))
const AdminAnalytics = lazy(() =>
  import('@/pages/admin/Analytics').then((m) => ({ default: m.AdminAnalytics })),
)
const AdminAIInsights = lazy(() =>
  import('@/pages/admin/AIInsights').then((m) => ({ default: m.AdminAIInsights })),
)
const AdminAIAssistant = lazy(() =>
  import('@/pages/admin/AIAssistant').then((m) => ({ default: m.AdminAIAssistant })),
)
const AdminSettings = lazy(() => import('@/pages/admin/Settings').then((m) => ({ default: m.AdminSettings })))
const WorkerDashboard = lazy(() =>
  import('@/pages/worker/Dashboard').then((m) => ({ default: m.WorkerDashboard })),
)
const WorkerBookings = lazy(() =>
  import('@/pages/worker/Bookings').then((m) => ({ default: m.WorkerBookings })),
)
const WorkerBookingDetail = lazy(() =>
  import('@/pages/worker/BookingDetail').then((m) => ({ default: m.WorkerBookingDetail })),
)
const WorkerSchedule = lazy(() =>
  import('@/pages/worker/Schedule').then((m) => ({ default: m.WorkerSchedule })),
)
const WorkerTasks = lazy(() => import('@/pages/worker/Tasks').then((m) => ({ default: m.WorkerTasks })))
const WorkerInventory = lazy(() =>
  import('@/pages/worker/Inventory').then((m) => ({ default: m.WorkerInventory })),
)
const WorkerAIAssistant = lazy(() =>
  import('@/pages/worker/AIAssistant').then((m) => ({ default: m.WorkerAIAssistant })),
)
const CustomerDashboard = lazy(() =>
  import('@/pages/customer/Dashboard').then((m) => ({ default: m.CustomerDashboard })),
)
const CustomerServices = lazy(() =>
  import('@/pages/customer/Services').then((m) => ({ default: m.CustomerServices })),
)
const CustomerServiceDetail = lazy(() =>
  import('@/pages/customer/ServiceDetail').then((m) => ({ default: m.CustomerServiceDetail })),
)
const CustomerBookings = lazy(() =>
  import('@/pages/customer/Bookings').then((m) => ({ default: m.CustomerBookings })),
)
const CustomerBookingDetail = lazy(() =>
  import('@/pages/customer/BookingDetail').then((m) => ({ default: m.CustomerBookingDetail })),
)
const CustomerInvoices = lazy(() =>
  import('@/pages/customer/Invoices').then((m) => ({ default: m.CustomerInvoices })),
)
const CustomerInvoiceDetail = lazy(() =>
  import('@/pages/customer/InvoiceDetail').then((m) => ({ default: m.CustomerInvoiceDetail })),
)
const CustomerProfile = lazy(() =>
  import('@/pages/customer/Profile').then((m) => ({ default: m.CustomerProfile })),
)
const CustomerAIAssistant = lazy(() =>
  import('@/pages/customer/AIAssistant').then((m) => ({ default: m.CustomerAIAssistant })),
)
const InvoicePrint = lazy(() =>
  import('@/pages/print/InvoicePrint').then((m) => ({ default: m.InvoicePrint })),
)

function PrivateRoute({ children, allowedRoles }: { children: React.ReactNode; allowedRoles: string[] }) {
  const { user, role, loading } = useAuth()

  if (loading) return <LoadingScreen />
  if (!user) return <Navigate to="/login" replace />
  if (!allowedRoles.includes(role)) return <Navigate to="/unauthorized" replace />

  return <>{children}</>
}

function AppRoutes() {
  const { role, loading } = useAuth()
  if (loading) return <LoadingScreen />
  const start =
    role === 'business_admin'
      ? '/admin/dashboard'
      : role === 'worker'
        ? '/worker'
        : role === 'customer'
          ? '/customer'
          : '/login'
  return (
    <Routes>
      <Route path="/reset" element={<ResetPassword />} />
      <Route path="/login" element={role ? <Navigate to={start} replace /> : <Login />} />
      <Route path="/register" element={role ? <Navigate to={start} replace /> : <Register />} />
      <Route path="/unauthorized" element={<Unauthorized />} />
      <Route
        path="/invoices/:id/print"
        element={
          <PrivateRoute allowedRoles={['business_admin', 'customer']}>
            <InvoicePrint />
          </PrivateRoute>
        }
      />

      <Route
        element={
          <PrivateRoute allowedRoles={['business_admin']}>
            <AdminLayout />
          </PrivateRoute>
        }
      >
        <Route path="/admin/dashboard" element={<AdminDashboard />} />
        <Route path="/admin/bookings" element={<AdminBookings />} />
        <Route path="/admin/workers" element={<AdminWorkers />} />
        <Route path="/admin/services" element={<AdminServices />} />
        <Route path="/admin/service-categories" element={<AdminServiceCategories />} />
        <Route path="/admin/inventory" element={<AdminInventory />} />
        <Route path="/admin/inventory/categories" element={<AdminInventoryCategories />} />
        <Route path="/admin/products" element={<AdminProducts />} />
        <Route path="/admin/products/categories" element={<AdminProductCategories />} />
        <Route path="/admin/sales" element={<AdminSales />} />
        <Route path="/admin/invoices" element={<AdminInvoices />} />
        <Route path="/admin/payments" element={<AdminPayments />} />
        <Route path="/admin/expenses" element={<AdminExpenses />} />
        <Route path="/admin/wallets" element={<AdminWallets />} />
        <Route path="/admin/tasks" element={<AdminTasks />} />
        <Route path="/admin/analytics" element={<AdminAnalytics />} />
        <Route path="/admin/ai-insights" element={<AdminAIInsights />} />
        <Route path="/admin/ai-assistant" element={<AdminAIAssistant />} />
        <Route path="/admin/settings" element={<AdminSettings />} />
      </Route>

      <Route
        element={
          <PrivateRoute allowedRoles={['worker']}>
            <WorkerLayout />
          </PrivateRoute>
        }
      >
        <Route path="/worker" element={<WorkerDashboard />} />
        <Route path="/worker/bookings" element={<WorkerBookings />} />
        <Route path="/worker/bookings/:id" element={<WorkerBookingDetail />} />
        <Route path="/worker/schedule" element={<WorkerSchedule />} />
        <Route path="/worker/tasks" element={<WorkerTasks />} />
        <Route path="/worker/inventory" element={<WorkerInventory />} />
        <Route path="/worker/ai-assistant" element={<WorkerAIAssistant />} />
      </Route>

      <Route
        element={
          <PrivateRoute allowedRoles={['customer']}>
            <CustomerLayout />
          </PrivateRoute>
        }
      >
        <Route path="/customer" element={<CustomerDashboard />} />
        <Route path="/customer/services" element={<CustomerServices />} />
        <Route path="/customer/services/:id" element={<CustomerServiceDetail />} />
        <Route path="/customer/book" element={<CustomerServiceDetail />} />
        <Route path="/customer/bookings" element={<CustomerBookings />} />
        <Route path="/customer/bookings/:id" element={<CustomerBookingDetail />} />
        <Route path="/customer/invoices" element={<CustomerInvoices />} />
        <Route path="/customer/invoices/:id" element={<CustomerInvoiceDetail />} />
        <Route path="/customer/profile" element={<CustomerProfile />} />
        <Route path="/customer/ai-assistant" element={<CustomerAIAssistant />} />
      </Route>

      <Route path="/" element={<Navigate to={start} replace />} />
      <Route path="*" element={<Navigate to={start} replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<LoadingScreen />}>
            <AppRoutes />
          </Suspense>
          <Toaster />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  )
}

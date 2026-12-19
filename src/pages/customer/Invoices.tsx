import { Badge } from '@/components/ui/Badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Select } from '@/components/ui/Select'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { formatCurrency, formatDate, getStatusBadgeClass } from '@/lib/utils'
import { FileText } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'

interface Invoice {
  id: string
  invoice_number: string
  invoice_date: string
  due_date: string
  total: number
  paid_amount: number
  remaining_amount: number
  status: string
}

export function CustomerInvoices() {
  const { business, membership } = useAuth()
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState<string>('all')

  useEffect(() => {
    if (!business || !membership) return
    fetchInvoices()
  }, [business, membership, statusFilter])

  const fetchInvoices = async () => {
    if (!business || !membership) return
    setLoading(true)
    try {
      const { data: customer } = await supabase
        .from('customers')
        .select('id')
        .eq('profile_id', membership.profile_id)
        .single()
      if (!customer) return

      let query = supabase
        .from('invoices')
        .select('*')
        .eq('customer_id', customer.id)
        .eq('business_id', business.id)
        .order('invoice_date', { ascending: false })
      if (statusFilter !== 'all') query = query.eq('status', statusFilter)

      const { data, error } = await query
      if (error) throw error
      setInvoices(data || [])
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Fetch invoices error:', error)
    } finally {
      setLoading(false)
    }
  }

  const getStatusBadge = (status: string) => <Badge className={getStatusBadgeClass(status)}>{status}</Badge>

  if (loading)
    return (
      <Card>
        <CardContent className="h-64 flex items-center justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-3 border-primary-600 border-t-transparent" />
        </CardContent>
      </Card>
    )

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">My Invoices</h1>
          <p className="text-gray-500">View your invoices and payment status</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filter</CardTitle>
        </CardHeader>
        <CardContent>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All' },
              { value: 'pending', label: 'Pending' },
              { value: 'partial', label: 'Partial' },
              { value: 'paid', label: 'Paid' },
              { value: 'overdue', label: 'Overdue' },
            ]}
            className="w-48"
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          {invoices.length === 0 ? (
            <div className="text-center py-12">
              <FileText className="h-12 w-12 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-500">No invoices yet</p>
            </div>
          ) : (
            <div className="space-y-3">
              {invoices.map((invoice) => (
                <Link key={invoice.id} to={`/customer/invoices/${invoice.id}`}>
                  <div className="p-4 border rounded-lg hover:bg-gray-50 transition-colors flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="p-3 bg-gray-100 rounded-lg">
                        <FileText className="h-6 w-6 text-gray-600" />
                      </div>
                      <div>
                        <div className="flex items-center gap-3">
                          <p className="font-medium text-gray-900">{invoice.invoice_number}</p>
                          {getStatusBadge(invoice.status)}
                        </div>
                        <p className="text-sm text-gray-500">
                          Issued: {formatDate(invoice.invoice_date)} • Due: {formatDate(invoice.due_date)}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-bold text-gray-900">{formatCurrency(invoice.total)}</p>
                      <p className="text-sm text-gray-500">Paid: {formatCurrency(invoice.paid_amount)}</p>
                      <p className="text-sm text-gray-500">Due: {formatCurrency(invoice.remaining_amount)}</p>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

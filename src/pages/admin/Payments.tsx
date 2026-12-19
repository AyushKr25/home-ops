import { Badge } from '@/components/ui/Badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/Table'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { formatCurrency, formatDate, formatTime } from '@/lib/utils'
import { Payment } from '@/types'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

export function AdminPayments() {
  const { business } = useAuth()
  const [payments, setPayments] = useState<Payment[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [methodFilter, setMethodFilter] = useState<string>('all')
  const [dateFilter, setDateFilter] = useState('')

  useEffect(() => {
    if (!business) return
    fetchPayments()
  }, [business, methodFilter, dateFilter])

  const fetchPayments = async () => {
    if (!business) return
    setLoading(true)
    try {
      let query = supabase
        .from('payments')
        .select('*, invoice:invoices(invoice_number, customer:customers(profile:profiles(full_name)))')
        .eq('business_id', business.id)
        .order('payment_date', { ascending: false })
      if (methodFilter !== 'all') query = query.eq('payment_method', methodFilter)
      if (dateFilter)
        query = query
          .gte('payment_date', dateFilter)
          .lt('payment_date', new Date(Date.parse(dateFilter) + 86400000).toISOString())
      const { data, error } = await query.limit(100)
      if (error) throw error
      setPayments(data || [])
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Fetch payments error:', error)
    } finally {
      setLoading(false)
    }
  }

  const visibleRows = payments.filter((row) =>
    JSON.stringify(row).toLowerCase().includes(search.trim().toLowerCase()),
  )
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
          <h1 className="text-2xl font-bold text-gray-900">Payments</h1>
          <p className="text-gray-500">View all payment records</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <Input placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} />
            <Select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All Methods' },
                { value: 'upi', label: 'UPI' },
                { value: 'cash', label: 'Cash' },
                { value: 'bank_transfer', label: 'Bank Transfer' },
                { value: 'card', label: 'Card' },
                { value: 'other', label: 'Other' },
              ]}
            />
            <Input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Invoice</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Method</TableHead>
                <TableHead>Reference</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-gray-500 py-8">
                    No payments
                  </TableCell>
                </TableRow>
              ) : (
                visibleRows.map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell>
                      <div>{formatDate(payment.payment_date)}</div>
                      <div className="text-xs text-gray-500">{formatTime(payment.payment_date)}</div>
                    </TableCell>
                    <TableCell className="font-mono">{payment.invoice?.invoice_number}</TableCell>
                    <TableCell>{payment.invoice?.customer?.profile?.full_name}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{payment.payment_method.toUpperCase()}</Badge>
                    </TableCell>
                    <TableCell>{payment.payment_reference || '—'}</TableCell>
                    <TableCell className="text-right font-medium">{formatCurrency(payment.amount)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}

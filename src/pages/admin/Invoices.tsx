import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/Table'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { formatCurrency, formatDate, getStatusBadgeClass } from '@/lib/utils'
import { Invoice, InvoiceStatus } from '@/types'
import { CreditCard, FileText } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

export function AdminInvoices() {
  const { business } = useAuth()
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null)
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'cash' | 'bank_transfer' | 'card' | 'other'>(
    'cash',
  )
  const [paymentReference, setPaymentReference] = useState('')
  const [paymentNotes, setPaymentNotes] = useState('')

  useEffect(() => {
    if (!business) return
    fetchInvoices()
  }, [business, statusFilter])

  const fetchInvoices = async () => {
    if (!business) return
    setLoading(true)
    try {
      let query = supabase
        .from('invoices')
        .select('*, customer:customers(profile:profiles(full_name, phone)), payments(*)')
        .eq('business_id', business.id)
        .order('invoice_date', { ascending: false })
      if (statusFilter !== 'all') query = query.eq('status', statusFilter)
      const { data, error } = await query.limit(100)
      if (error) throw error
      setInvoices(data || [])
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Fetch invoices error:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleRecordPayment = async () => {
    if (!selectedInvoice || !paymentAmount) return
    try {
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/record-payment`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify({
          invoice_id: selectedInvoice.id,
          amount: Number(paymentAmount),
          payment_method: paymentMethod,
          payment_reference: paymentReference,
          notes: paymentNotes,
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error)
      fetchInvoices()
      setShowPaymentModal(false)
      setPaymentAmount('')
      setPaymentReference('')
      setPaymentNotes('')
      setSelectedInvoice(null)
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Record payment error:', error)
    }
  }

  const getStatusBadge = (status: InvoiceStatus) => (
    <Badge className={getStatusBadgeClass(status)}>{status}</Badge>
  )

  const visibleRows = invoices.filter((row) =>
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
          <h1 className="text-2xl font-bold text-gray-900">Invoices</h1>
          <p className="text-gray-500">Manage invoices and payments</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} />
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
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice #</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Due Date</TableHead>
                <TableHead>Total</TableHead>
                <TableHead>Paid</TableHead>
                <TableHead>Remaining</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center text-gray-500 py-8">
                    No invoices
                  </TableCell>
                </TableRow>
              ) : (
                visibleRows.map((invoice) => (
                  <TableRow key={invoice.id}>
                    <TableCell className="font-mono">{invoice.invoice_number}</TableCell>
                    <TableCell>
                      <div>{invoice.customer?.profile?.full_name}</div>
                      <div className="text-xs text-gray-500">{invoice.customer?.profile?.phone}</div>
                    </TableCell>
                    <TableCell>{formatDate(invoice.invoice_date)}</TableCell>
                    <TableCell>{formatDate(invoice.due_date)}</TableCell>
                    <TableCell className="font-medium">{formatCurrency(invoice.total)}</TableCell>
                    <TableCell>{formatCurrency(invoice.paid_amount)}</TableCell>
                    <TableCell className="font-medium">{formatCurrency(invoice.remaining_amount)}</TableCell>
                    <TableCell>{getStatusBadge(invoice.status)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSelectedInvoice(invoice)
                            setShowPaymentModal(true)
                            setPaymentAmount(String(invoice.remaining_amount))
                          }}
                          disabled={invoice.status === 'paid' || invoice.remaining_amount <= 0}
                        >
                          <CreditCard className="h-4 w-4 mr-1" /> Pay
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => window.open(`/invoices/${invoice.id}/print`, '_blank')}
                        >
                          <FileText className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Modal open={showPaymentModal} onOpenChange={setShowPaymentModal} title="Record Payment" size="sm">
        <div className="space-y-4">
          <p>
            Invoice: <strong>{selectedInvoice?.invoice_number}</strong>
          </p>
          <p>
            Remaining:{' '}
            <strong className="text-primary-600">
              {formatCurrency(selectedInvoice?.remaining_amount || 0)}
            </strong>
          </p>
          <Input
            label="Amount"
            type="number"
            step="0.01"
            value={paymentAmount}
            onChange={(e) => setPaymentAmount(e.target.value)}
          />
          <Select
            label="Payment Method"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as any)}
            options={[
              { value: 'upi', label: 'UPI' },
              { value: 'cash', label: 'Cash' },
              { value: 'bank_transfer', label: 'Bank Transfer' },
              { value: 'card', label: 'Card' },
              { value: 'other', label: 'Other' },
            ]}
          />
          <Input
            label="Reference"
            value={paymentReference}
            onChange={(e) => setPaymentReference(e.target.value)}
            placeholder="Transaction ID"
          />
          <Input label="Notes" value={paymentNotes} onChange={(e) => setPaymentNotes(e.target.value)} />
          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={() => setShowPaymentModal(false)}>
              Cancel
            </Button>
            <Button onClick={handleRecordPayment}>Record Payment</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

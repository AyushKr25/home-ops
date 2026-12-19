import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/Table'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { formatCurrency, formatDate, getStatusBadgeClass } from '@/lib/utils'
import { ArrowLeft, CreditCard, DollarSign, Eye, User } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'

interface InvoiceDetail {
  id: string
  invoice_number: string
  invoice_date: string
  due_date: string
  subtotal: number
  discount: number
  tax: number
  total: number
  paid_amount: number
  remaining_amount: number
  status: string
  notes: string | null
  customer: {
    profile: { full_name: string; phone: string }
    address: string | null
    city: string | null
    pincode: string | null
  }
  items: Array<{
    description: string
    quantity: number
    unit_price: number
    discount: number
    tax: number
    total: number
  }>
  payments: Array<{
    amount: number
    payment_method: string
    payment_date: string
    payment_reference: string | null
  }>
}

export function CustomerInvoiceDetail() {
  const { id } = useParams<{ id: string }>()
  const { business, membership } = useAuth()
  const navigate = useNavigate()
  const [invoice, setInvoice] = useState<InvoiceDetail | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!business || !membership || !id) return
    fetchInvoice()
  }, [business, membership, id])

  const fetchInvoice = async () => {
    if (!business || !membership || !id) return
    setLoading(true)
    try {
      const { data: customer } = await supabase
        .from('customers')
        .select('id')
        .eq('profile_id', membership.profile_id)
        .single()
      if (!customer) return

      const { data, error } = await supabase
        .from('invoices')
        .select(
          `
        *,
        customer:customers(profile:profiles(full_name, phone), address, city, pincode),
        items:invoice_items(*),
        payments(*)
      `,
        )
        .eq('id', id)
        .eq('customer_id', customer.id)
        .eq('business_id', business.id)
        .single()

      if (error) throw error
      setInvoice(data)
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Fetch invoice error:', error)
      navigate('/customer/invoices')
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

  if (!invoice)
    return (
      <div className="text-center py-8">
        <p className="text-gray-500">Invoice not found</p>
        <Link to="/customer/invoices">
          <Button className="mt-4">Back to Invoices</Button>
        </Link>
      </div>
    )

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Link to="/customer/invoices">
            <Button variant="ghost">
              <ArrowLeft className="h-4 w-4 mr-1" /> Back
            </Button>
          </Link>
          <h1 className="text-2xl font-bold text-gray-900">Invoice {invoice.invoice_number}</h1>
          <p className="text-gray-500">Issued on {formatDate(invoice.invoice_date)}</p>
        </div>
        <div className="flex items-center gap-3">{getStatusBadge(invoice.status)}</div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Invoice Details</CardTitle>
              <Link to={`/invoices/${invoice.id}/print`} target="_blank">
                <Button variant="outline">
                  <Eye className="h-4 w-4 mr-1" /> Print Preview
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-500">Invoice Date</p>
                  <p className="font-medium">{formatDate(invoice.invoice_date)}</p>
                </div>
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-500">Due Date</p>
                  <p className="font-medium">{formatDate(invoice.due_date)}</p>
                </div>
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-500">Subtotal</p>
                  <p className="font-medium">{formatCurrency(invoice.subtotal)}</p>
                </div>
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-500">Discount</p>
                  <p className="font-medium">{formatCurrency(invoice.discount)}</p>
                </div>
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-500">Tax</p>
                  <p className="font-medium">{formatCurrency(invoice.tax)}</p>
                </div>
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-500">Total</p>
                  <p className="text-2xl font-bold text-primary-600">{formatCurrency(invoice.total)}</p>
                </div>
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-500">Paid</p>
                  <p className="font-medium text-green-600">{formatCurrency(invoice.paid_amount)}</p>
                </div>
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-500">Remaining</p>
                  <p className="font-medium text-red-600">{formatCurrency(invoice.remaining_amount)}</p>
                </div>
              </div>

              {invoice.notes && (
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-500">Notes</p>
                  <p className="text-gray-600">{invoice.notes}</p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Line Items</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Description</TableHead>
                    <TableHead>Qty</TableHead>
                    <TableHead>Unit Price</TableHead>
                    <TableHead>Discount</TableHead>
                    <TableHead>Tax</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoice.items.map((item, i) => (
                    <TableRow key={i}>
                      <TableCell>{item.description}</TableCell>
                      <TableCell>{item.quantity}</TableCell>
                      <TableCell>{formatCurrency(item.unit_price)}</TableCell>
                      <TableCell>{formatCurrency(item.discount)}</TableCell>
                      <TableCell>{formatCurrency(item.tax)}</TableCell>
                      <TableCell className="text-right font-medium">{formatCurrency(item.total)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {invoice.payments.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Payment History</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Reference</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {invoice.payments.map((p, i) => (
                      <TableRow key={i}>
                        <TableCell>{formatDate(p.payment_date)}</TableCell>
                        <TableCell className="uppercase">{p.payment_method}</TableCell>
                        <TableCell>{p.payment_reference || '—'}</TableCell>
                        <TableCell className="text-right font-medium">{formatCurrency(p.amount)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <DollarSign className="h-5 w-5" /> Amount Due
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="text-center p-6 bg-gray-50 rounded-lg">
                <p className="text-sm text-gray-500">Total Amount</p>
                <p className="text-4xl font-bold text-gray-900">{formatCurrency(invoice.total)}</p>
              </div>
              <div className="text-center p-4 bg-green-50 rounded-lg">
                <p className="text-sm text-gray-500">Amount Paid</p>
                <p className="text-2xl font-bold text-green-600">{formatCurrency(invoice.paid_amount)}</p>
              </div>
              <div className="text-center p-4 bg-red-50 rounded-lg border border-red-200">
                <p className="text-sm text-gray-500">Balance Due</p>
                <p className="text-2xl font-bold text-red-600">{formatCurrency(invoice.remaining_amount)}</p>
              </div>
              {invoice.remaining_amount > 0 && (
                <Button
                  className="w-full py-3 text-lg bg-primary-600 hover:bg-primary-700"
                  onClick={() => navigate(`/customer/invoices/${invoice.id}/pay`)}
                >
                  <CreditCard className="h-5 w-5 mr-2" /> Pay Now
                </Button>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-5 w-5" /> Billed To
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <p className="font-medium">{invoice.customer?.profile?.full_name}</p>
              <p className="text-gray-500">{invoice.customer?.profile?.phone}</p>
              <p className="text-gray-500">
                {[invoice.customer.address, invoice.customer.city, invoice.customer.pincode]
                  .filter(Boolean)
                  .join(', ')}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

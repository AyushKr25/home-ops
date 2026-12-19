import { supabase } from '@/lib/supabase'
import { formatCurrency, formatDate } from '@/lib/utils'
import { Business, Customer, Invoice, InvoiceItem } from '@/types'
import { Printer } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { toast } from 'sonner'

// Printable invoice view — protected route, renders without app chrome.

interface PrintInvoiceData extends Invoice {
  business: Business
  customer: Customer
  items: InvoiceItem[]
}

export function InvoicePrint() {
  const { id } = useParams<{ id: string }>()
  const [data, setData] = useState<PrintInvoiceData | null>(null)
  const [loading, setLoading] = useState(true)
  const [printing, setPrinting] = useState(false)

  useEffect(() => {
    if (!id) return
    fetchInvoiceData()
  }, [id])

  const fetchInvoiceData = async () => {
    if (!id) return
    setLoading(true)
    try {
      const { data: invoiceData, error } = await supabase
        .from('invoices')
        .select(
          `
          *,
          customer:customers(profile:profiles(full_name, phone), address, city, pincode),
          items:invoice_items(*),
          business:businesses(*)
        `,
        )
        .eq('id', id)
        .single()

      if (error) throw error
      setData(invoiceData)
    } catch (error) {
      toast.error((error as Error).message || 'Unable to save changes')
      console.error('Fetch invoice error:', error)
    } finally {
      setLoading(false)
    }
  }

  const handlePrint = () => {
    setPrinting(true)
    window.print()
    setTimeout(() => setPrinting(false), 1000)
  }

  useEffect(() => {
    const handleBeforePrint = () => setPrinting(true)
    const handleAfterPrint = () => setPrinting(false)
    window.addEventListener('beforeprint', handleBeforePrint)
    window.addEventListener('afterprint', handleAfterPrint)
    return () => {
      window.removeEventListener('beforeprint', handleBeforePrint)
      window.removeEventListener('afterprint', handleAfterPrint)
    }
  }, [])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="animate-spin rounded-full h-8 w-8 border-3 border-primary-600 border-t-transparent" />
      </div>
    )
  }

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-900">Invoice Not Found</h1>
          <p className="text-gray-500 mt-2">The requested invoice could not be found.</p>
        </div>
      </div>
    )
  }

  // The query row IS the invoice; customer/items/business arrive as embedded resources
  const invoice = data
  const { business, customer, items } = data

  return (
    <div className="min-h-screen bg-white p-8">
      {/* Print Header - Hidden on Screen */}
      <div className="print-only mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">INVOICE</h1>
          <p className="text-gray-600">{business.name}</p>
        </div>
        <button
          onClick={handlePrint}
          className="no-print fixed top-4 right-4 bg-primary-600 text-white px-4 py-2 rounded-lg hover:bg-primary-700 flex items-center gap-2"
        >
          <Printer className="h-5 w-5" />
          Print / Save as PDF
        </button>
      </div>

      {/* Invoice Header */}
      <div className="mb-8">
        <div className="flex items-start justify-between mb-6">
          <div>
            <h2 className="text-3xl font-bold text-gray-900">INVOICE</h2>
            <p className="text-gray-600 mt-1">{invoice.invoice_number}</p>
          </div>
          <div className="text-right">
            <p className="font-medium">Date: {formatDate(invoice.invoice_date)}</p>
            <p className="font-medium">Due: {formatDate(invoice.due_date)}</p>
          </div>
        </div>

        {/* Business Info */}
        <div className="grid grid-cols-2 gap-8 mb-6">
          <div>
            <h3 className="font-semibold text-gray-900 mb-2">From</h3>
            <p className="font-medium">{business.name}</p>
            {business.address && <p className="text-gray-600">{business.address}</p>}
            {business.phone && <p className="text-gray-600">{business.phone}</p>}
            {business.email && <p className="text-gray-600">{business.email}</p>}
          </div>
          <div>
            <h3 className="font-semibold text-gray-900 mb-2">Bill To</h3>
            <p className="font-medium">{customer.profile?.full_name}</p>
            {customer.profile?.phone && <p className="text-gray-600">{customer.profile.phone}</p>}
            {customer.address && <p className="text-gray-600">{customer.address}</p>}
            {customer.city && (
              <p className="text-gray-600">
                {customer.city} {customer.pincode || ''}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Line Items */}
      <div className="mb-6">
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-gray-100">
              <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700 border-b-2 border-gray-300">
                Description
              </th>
              <th className="px-4 py-3 text-center text-sm font-semibold text-gray-700 border-b-2 border-gray-300">
                Qty
              </th>
              <th className="px-4 py-3 text-right text-sm font-semibold text-gray-700 border-b-2 border-gray-300">
                Unit Price
              </th>
              <th className="px-4 py-3 text-right text-sm font-semibold text-gray-700 border-b-2 border-gray-300">
                Discount
              </th>
              <th className="px-4 py-3 text-right text-sm font-semibold text-gray-700 border-b-2 border-gray-300">
                Tax
              </th>
              <th className="px-4 py-3 text-right text-sm font-semibold text-gray-700 border-b-2 border-gray-300">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => (
              <tr key={index} className="border-b border-gray-200">
                <td className="px-4 py-3 text-sm text-gray-900">{item.description}</td>
                <td className="px-4 py-3 text-center text-sm text-gray-600">{item.quantity}</td>
                <td className="px-4 py-3 text-right text-sm text-gray-600">
                  {formatCurrency(item.unit_price)}
                </td>
                <td className="px-4 py-3 text-right text-sm text-gray-600">
                  {formatCurrency(item.discount)}
                </td>
                <td className="px-4 py-3 text-right text-sm text-gray-600">{formatCurrency(item.tax)}</td>
                <td className="px-4 py-3 text-right text-sm font-medium text-gray-900">
                  {formatCurrency(item.total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Totals */}
      <div className="mb-8">
        <div className="flex justify-end">
          <div className="w-64 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Subtotal</span>
              <span className="font-medium">{formatCurrency(invoice.subtotal)}</span>
            </div>
            {invoice.discount > 0 && (
              <div className="flex justify-between text-sm text-green-600">
                <span>Discount</span>
                <span className="font-medium">-{formatCurrency(invoice.discount)}</span>
              </div>
            )}
            {invoice.tax > 0 && (
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Tax</span>
                <span className="font-medium">{formatCurrency(invoice.tax)}</span>
              </div>
            )}
            <div className="border-t border-gray-300 pt-2">
              <div className="flex justify-between text-lg font-bold">
                <span>Total</span>
                <span>{formatCurrency(invoice.total)}</span>
              </div>
            </div>
            <div className="flex justify-between text-sm text-gray-600">
              <span>Paid</span>
              <span className="font-medium">{formatCurrency(invoice.paid_amount)}</span>
            </div>
            <div className="flex justify-between text-sm text-red-600 font-bold">
              <span>Balance Due</span>
              <span>{formatCurrency(invoice.remaining_amount)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Payment Status */}
      <div className="mb-6 p-4 bg-gray-50 rounded-lg">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-semibold">
              Payment Status: <span className="capitalize">{invoice.status}</span>
            </p>
            <p className="text-sm text-gray-600">Amount Due: {formatCurrency(invoice.remaining_amount)}</p>
          </div>
        </div>
      </div>

      {/* Notes */}
      {invoice.notes && (
        <div className="mb-6">
          <h3 className="font-semibold text-gray-900 mb-2">Notes</h3>
          <p className="text-gray-600">{invoice.notes}</p>
        </div>
      )}

      {/* Footer */}
      <div className="border-t border-gray-300 pt-6">
        <p className="text-center text-sm text-gray-500">Thank you for your business!</p>
        <p className="text-center text-sm text-gray-500 mt-2">This is a computer-generated invoice.</p>
      </div>

      <style>{`
        @media print {
          .no-print { display: none !important; }
          .print-only { display: block !important; }
          @page { margin: 1cm; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>
    </div>
  )
}

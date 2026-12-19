import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { formatRelativeTime } from '@/lib/utils'
import {
  AlertTriangle,
  Bot,
  Calendar,
  CheckCircle,
  DollarSign,
  Package,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

interface AIInsight {
  id: string
  type: string
  title: string
  description: string
  data: Record<string, unknown>
  priority: 'low' | 'medium' | 'high'
  is_read: boolean
  created_at: string
}

export function AdminAIInsights() {
  const { business } = useAuth()
  const [insights, setInsights] = useState<AIInsight[]>([])
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)

  useEffect(() => {
    if (!business) return
    fetchInsights()
  }, [business])

  const fetchInsights = async () => {
    if (!business) return
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('ai_insights')
        .select('*')
        .eq('business_id', business.id)
        .order('created_at', { ascending: false })
        .limit(50)
      if (error) throw error
      setInsights(data || [])
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Fetch insights error:', error)
    } finally {
      setLoading(false)
    }
  }

  const generateInsights = async () => {
    if (!business) return
    setGenerating(true)
    try {
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ai-insights`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify({ business_id: business.id }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error)
      fetchInsights()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not generate insights')
    } finally {
      setGenerating(false)
    }
  }

  const markAsRead = async (insight: AIInsight) => {
    if (insight.is_read) return
    try {
      await supabase.from('ai_insights').update({ is_read: true }).eq('id', insight.id).throwOnError()
      setInsights((prev) => prev.map((i) => (i.id === insight.id ? { ...i, is_read: true } : i)))
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Mark read error:', error)
    }
  }

  const getPriorityIcon = (priority: string) => {
    switch (priority) {
      case 'high':
        return <AlertTriangle className="h-5 w-5 text-red-500" />
      case 'medium':
        return <TrendingUp className="h-5 w-5 text-yellow-500" />
      default:
        return <Sparkles className="h-5 w-5 text-blue-500" />
    }
  }

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'inventory':
        return <Package className="h-5 w-5" />
      case 'revenue':
        return <DollarSign className="h-5 w-5" />
      case 'booking':
        return <Calendar className="h-5 w-5" />
      case 'task':
        return <CheckCircle className="h-5 w-5" />
      default:
        return <Bot className="h-5 w-5" />
    }
  }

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
          <h1 className="text-2xl font-bold text-gray-900">AI Insights</h1>
          <p className="text-gray-500">Recent activity and suggested next steps</p>
        </div>
        <Button onClick={generateInsights} loading={generating}>
          <RefreshCw className="h-4 w-4 mr-2" /> Generate Insights
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {insights.map((insight) => (
          <Card key={insight.id} className={insight.is_read ? 'opacity-70' : 'ring-2 ring-primary-500'}>
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="p-2 bg-primary-100 rounded-lg text-primary-600">
                      {getTypeIcon(insight.type)}
                    </span>
                    <h4 className="font-semibold text-gray-900">{insight.title}</h4>
                  </div>
                  <p className="text-sm text-gray-600 mb-3">{insight.description}</p>
                  <div className="flex items-center gap-3 text-xs text-gray-500">
                    <span className="flex items-center gap-1">
                      {getPriorityIcon(insight.priority)}{' '}
                      <span className="capitalize">{insight.priority}</span>
                    </span>
                    <span>{formatRelativeTime(insight.created_at)}</span>
                  </div>
                </div>
                {!insight.is_read && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => markAsRead(insight)}
                    className="text-green-600"
                  >
                    <CheckCircle className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {insights.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center">
            <Bot className="h-12 w-12 text-gray-300 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No insights yet</h3>
            <p className="text-gray-500 mb-4">
              Click "Generate Insights" to get AI-powered business analysis
            </p>
            <Button onClick={generateInsights} loading={generating}>
              <Sparkles className="h-4 w-4 mr-2" /> Generate Insights
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

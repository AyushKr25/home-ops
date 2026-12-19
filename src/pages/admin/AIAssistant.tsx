import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { toast } from '@/components/ui/Toast'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import { Bot, Copy, Loader2, Send, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

interface AIMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  created_at: string
}

export function AdminAIAssistant() {
  const { business } = useAuth()
  const [messages, setMessages] = useState<AIMessage[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [conversationId, setConversationId] = useState<string | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const scrollAreaRef = useRef<HTMLDivElement>(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView?.({ behavior: 'smooth' })
    scrollAreaRef.current?.scrollTo?.({ top: scrollAreaRef.current.scrollHeight, behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  useEffect(() => {
    loadConversation()
  }, [])

  const loadConversation = async () => {
    if (!business) return
    try {
      const { data: conv } = await supabase
        .from('ai_conversations')
        .select('id')
        .eq('business_id', business.id)
        .eq('user_id', (await supabase.auth.getUser()).data.user?.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (conv) {
        setConversationId(conv.id)
        const { data: msgs } = await supabase
          .from('ai_messages')
          .select('*')
          .eq('conversation_id', conv.id)
          .order('created_at', { ascending: true })
        if (msgs) setMessages(msgs)
      }
    } catch (error) {
      toast.error((error as Error).message || 'Please try again')
      console.error('Load conversation error:', error)
    }
  }

  const sendMessage = async () => {
    if (!input.trim() || loading || !business) return

    const userMessage = input.trim()
    setInput('')
    setLoading(true)

    const tempId = `temp-${Date.now()}`
    setMessages((prev) => [
      ...prev,
      { id: tempId, role: 'user', content: userMessage, created_at: new Date().toISOString() },
    ])

    try {
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ai-chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify({ send_to_gemini: true, message: userMessage, conversation_id: conversationId }),
      })

      const data = await response.json()

      if (!response.ok) throw new Error(data.error || 'Failed to get response')

      setMessages((prev) => prev.filter((m) => m.id !== tempId))
      setMessages((prev) => [
        ...prev,
        { id: tempId, role: 'user', content: userMessage, created_at: new Date().toISOString() },
      ])
      setMessages((prev) => [
        ...prev,
        {
          id: `temp-${Date.now()}-ai`,
          role: 'assistant',
          content: data.response,
          created_at: new Date().toISOString(),
        },
      ])
      setConversationId(data.conversation_id)
    } catch (error) {
      toast.error((error as Error).message || 'Unable to save changes')
      console.error('Chat error:', error)
      setMessages((prev) => prev.filter((m) => m.id !== tempId))
      toast.error('AI Assistant is temporarily unavailable')
    } finally {
      setLoading(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  const clearConversation = async () => {
    if (conversationId) {
      await supabase.from('ai_conversations').delete().eq('id', conversationId).throwOnError()
    }
    setMessages([])
    setConversationId(null)
  }

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text)
    toast.success('Copied to clipboard')
  }

  const suggestedPrompts = [
    "Give me a summary of today's business",
    'Which inventory items are low in stock?',
    'Which invoices are overdue?',
    'What were our biggest expenses this month?',
    'Which service generated the most revenue?',
    'What tasks are overdue?',
  ]

  return (
    <div className="h-[70vh] flex flex-col">
      <Card className="flex-1 flex flex-col">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-primary-600" />
            HomeOps AI Assistant
          </CardTitle>
        </CardHeader>

        <div className="flex-1 min-h-0 overflow-y-auto" ref={scrollAreaRef}>
          <div className="p-4 space-y-4">
            {messages.length === 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium text-gray-600">Suggested questions:</p>
                <div className="flex flex-wrap gap-2">
                  {suggestedPrompts.map((prompt, i) => (
                    <Button
                      key={i}
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setInput(prompt)
                      }}
                      className="text-xs h-auto px-3 py-1.5"
                    >
                      {prompt}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((message) => (
              <div
                key={message.id}
                className={cn('flex gap-3', message.role === 'user' ? 'justify-end' : '')}
              >
                <div
                  className={cn(
                    'max-w-[80%] rounded-2xl px-4 py-2',
                    message.role === 'user'
                      ? 'bg-primary-600 text-white rounded-br-md'
                      : 'bg-gray-100 text-gray-900 rounded-bl-md',
                  )}
                >
                  <p className="text-sm whitespace-pre-wrap break-words">{message.content}</p>
                  <div className="flex items-center gap-2 mt-1 opacity-70">
                    <span className="text-xs">{new Date(message.created_at).toLocaleTimeString()}</span>
                    {message.role === 'assistant' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 px-2"
                        onClick={() => copyToClipboard(message.content)}
                      >
                        <Copy className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex gap-3 justify-start">
                <div className="bg-gray-100 text-gray-900 rounded-2xl px-4 py-2 rounded-bl-md flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span className="text-sm">Thinking...</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </div>

        <CardContent className="p-4 border-t">
          <div className="flex gap-2">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask HomeOps AI..."
              className="flex-1"
              disabled={loading}
            />
            <Button
              aria-label="Send to Gemini"
              onClick={sendMessage}
              disabled={!input.trim() || loading}
              size="lg"
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex items-center justify-between mt-2">
            <p className="text-xs text-gray-500">
              Your question goes to Google Gemini. Leave out personal details.
            </p>
            <Button variant="ghost" size="sm" onClick={clearConversation} disabled={messages.length === 0}>
              <Trash2 className="h-4 w-4 mr-1" /> Clear
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

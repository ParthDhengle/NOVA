'use client'

import { useEffect, useRef, useState } from 'react'
import { AlertCircle, ArrowDown, Sparkles } from 'lucide-react'

import { chatApi } from '@/lib/api/chat'
import type {
  AgentEvent,
  Approval,
  ChatMessage,
  ChatMode,
  SendMessageRequest,
} from '@/lib/api/types'

import { connectSSE } from './sse'
import { ChatMessages } from './ChatMessages'
import { ChatComposer } from './ChatComposer'

type Props = {
  initialChatId?: string | null
  onChatChanged?: () => void
  projectId?: string | null
  agentId?: string
  modelId?: string
  mode?: ChatMode
  toolIds?: string[]
  connectorIds?: string[]
  fileIds?: string[]
}

function createMessage(
  role: ChatMessage['role'],
  content: string,
  streaming = false,
): ChatMessage {
  return {
    id: crypto.randomUUID(),
    role,
    content,
    createdAt: new Date().toISOString(),
    streaming,
    events: [],
  }
}

export function Chat({
  initialChatId = null,
  onChatChanged,
  projectId,
  agentId = '',
  modelId = '',
  mode = 'Chat',
  toolIds = [],
  connectorIds = [],
  fileIds = [],
}: Props) {
  const [chatId, setChatId] = useState<string | null>(initialChatId)
  const [currentMode, setCurrentMode] = useState<ChatMode>(mode)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [streaming, setStreaming] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pendingApproval, setPendingApproval] = useState<Approval | null>(null)
  const [submittingApproval, setSubmittingApproval] = useState(false)
  const [showScrollBottom, setShowScrollBottom] = useState(false)

  const requestIdRef = useRef(0)
  const abortControllerRef = useRef<AbortController | null>(null)
  const closeStreamRef = useRef<(() => void) | null>(null)
  const scrollContainerRef = useRef<HTMLElement>(null)

  function closeStream() {
    closeStreamRef.current?.()
    closeStreamRef.current = null

    abortControllerRef.current?.abort()
    abortControllerRef.current = null
  }

  function finishRun() {
    setStreaming(false)
    setSubmittingApproval(false)
    setMessages(current =>
      current.map(message =>
        message.streaming ? { ...message, streaming: false } : message,
      ),
    )
    closeStream()
  }

  function updateLastAssistant(update: (message: ChatMessage) => ChatMessage) {
    setMessages(current => {
      for (let i = current.length - 1; i >= 0; i--) {
        if (current[i].role === 'assistant') {
          const next = [...current]
          next[i] = update(current[i])
          return next
        }
      }
      return current
    })
  }

  function handleEvent(event: AgentEvent) {
    if (event.type === 'chat_init') {
      setChatId(String(event.chat_id))
      onChatChanged?.()
      return
    }

    if (event.type === 'message_delta') {
      if (!event.delta) return
      updateLastAssistant(message => ({
        ...message,
        content: message.content + event.delta,
      }))
      return
    }

    if (event.type === 'agent_token') return

    if (event.type === 'human_approval_required') {
      setPendingApproval(event.approval)
      setStreaming(false)
      updateLastAssistant(message => ({
        ...message,
        events: [...message.events, event],
      }))
      return
    }

    updateLastAssistant(message => ({
      ...message,
      events: [...message.events, event],
    }))

    if (event.type === 'error') {
      setError(event.message)
      setPendingApproval(null)
      finishRun()
      return
    }

    if (event.type === 'run_complete' || event.type === 'run_cancelled') {
      setPendingApproval(null)
      finishRun()
      onChatChanged?.()
    }
  }

  async function consumeStreamResponse(response: Response, requestId: number, signal: AbortSignal) {
    closeStreamRef.current = connectSSE(
      response,
      {
        onEvent: event => {
          if (requestId === requestIdRef.current) handleEvent(event)
        },
        onError: cause => {
          if (requestId !== requestIdRef.current) return
          setError(cause.message)
          finishRun()
        },
        onClose: () => {
          if (requestId === requestIdRef.current && !pendingApproval) {
            finishRun()
          }
        },
      },
      signal,
    )
  }

  async function sendMessage(message: string) {
    if (typeof message !== 'string') return
    const text = message.trim()
    if (!text || streaming || loading) return

    const requestId = ++requestIdRef.current
    setError(null)
    setPendingApproval(null)

    setMessages(current => [
      ...current,
      createMessage('user', text),
      createMessage('assistant', '', true),
    ])

    setStreaming(true)

    const controller = new AbortController()
    abortControllerRef.current = controller

    const payload: SendMessageRequest = {
      message: text,
      chat_id: typeof chatId === 'string' && chatId ? chatId : undefined,
      project_id: typeof projectId === 'string' && projectId ? projectId : undefined,
      agent_id: typeof agentId === 'string' && agentId ? agentId : undefined,
      model_id: typeof modelId === 'string' && modelId ? modelId : undefined,
      mode: currentMode,
      tool_ids: Array.isArray(toolIds) ? toolIds.filter((id): id is string => typeof id === 'string') : [],
      connector_ids: Array.isArray(connectorIds) ? connectorIds.filter((id): id is string => typeof id === 'string') : [],
      file_ids: Array.isArray(fileIds) ? fileIds.filter((id): id is string => typeof id === 'string') : [],
    }

    try {
      const response = await chatApi.sendMessageStream(payload, controller.signal)
      if (requestId !== requestIdRef.current) return
      await consumeStreamResponse(response, requestId, controller.signal)
    } catch (cause) {
      if (requestId !== requestIdRef.current || controller.signal.aborted) return
      setError(cause instanceof Error ? cause.message : 'Unable to send message.')
      finishRun()
    }
  }

  async function handleApproveTool(approved: boolean) {
    if (!chatId || !pendingApproval || submittingApproval) return

    const requestId = ++requestIdRef.current
    setSubmittingApproval(true)
    setStreaming(true)
    setPendingApproval(null)
    updateLastAssistant(m => ({ ...m, streaming: true }))

    const controller = new AbortController()
    abortControllerRef.current = controller

    try {
      const response = await chatApi.approveToolStream(
        chatId,
        { approved },
        controller.signal,
      )
      if (requestId !== requestIdRef.current) return
      await consumeStreamResponse(response, requestId, controller.signal)
    } catch (cause) {
      if (requestId !== requestIdRef.current || controller.signal.aborted) return
      setError(cause instanceof Error ? cause.message : 'Failed to submit approval.')
      finishRun()
    }
  }

  function stopGeneration() {
    requestIdRef.current++
    finishRun()
  }

  function handleScroll() {
    const el = scrollContainerRef.current
    if (!el) return
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    setShowScrollBottom(distanceFromBottom > 180)
  }

  function scrollToBottom() {
    const el = scrollContainerRef.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }

  useEffect(() => {
    if (!initialChatId) {
      setChatId(null)
      setMessages([])
      setPendingApproval(null)
      setLoading(false)
      return
    }

    const controller = new AbortController()

    async function loadConversation() {
      setLoading(true)
      setError(null)
      setPendingApproval(null)

      try {
        const conversation = await chatApi.get(initialChatId!, controller.signal)
        if (controller.signal.aborted) return

        setChatId(String(conversation.id))
        setMessages(
          conversation.messages.map(message => ({
            id: String(message.id),
            role: message.role,
            content: message.content,
            createdAt: message.created_at,
            streaming: false,
            events: [],
          })),
        )
      } catch (cause) {
        if (!controller.signal.aborted) {
          setError(cause instanceof Error ? cause.message : 'Unable to load conversation.')
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    void loadConversation()
    return () => controller.abort()
  }, [initialChatId])

  useEffect(() => {
    return () => {
      requestIdRef.current++
      closeStream()
    }
  }, [])

  return (
    <div className="relative flex h-full max-h-screen min-h-0 flex-col overflow-hidden bg-[#0b1016] text-gray-100">
      {/* Top Header */}
      <header className="z-10 flex shrink-0 items-center justify-between border-b border-white/[0.06] bg-[#0b1016]/90 px-5 py-3 backdrop-blur-md sm:px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-sky-400/25 bg-sky-400/[0.08]">
            <Sparkles size={16} className="text-sky-400" />
          </div>

          <div>
            <h1 className="text-sm font-semibold tracking-wide text-white">NOVA</h1>
            <p className="text-[10px] text-gray-500">
              {currentMode === 'Research' ? 'Research workspace' : 'AI assistant'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-full border border-white/[0.06] bg-white/[0.02] px-2.5 py-1">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              streaming
                ? 'animate-pulse bg-emerald-400'
                : pendingApproval
                  ? 'animate-pulse bg-amber-400'
                  : 'bg-gray-500'
            }`}
          />
          <span className="text-[11px] font-medium text-gray-400">
            {streaming ? 'Working' : pendingApproval ? 'Needs approval' : 'Ready'}
          </span>
        </div>
      </header>

      {/* Error Banner */}
      {error && (
        <div className="mx-auto mt-3 flex w-[calc(100%-2rem)] max-w-4xl shrink-0 items-center gap-2 rounded-xl border border-red-400/25 bg-red-500/[0.08] px-3.5 py-2.5 text-xs text-red-200">
          <AlertCircle size={14} className="shrink-0 text-red-400" />
          <span className="flex-1 break-words">{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="rounded-md px-2 py-0.5 text-red-300/80 hover:bg-red-400/10 hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Scrollable Chat History */}
      <main
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="min-h-0 flex-1 overflow-y-auto scroll-smooth"
      >
        <ChatMessages
          messages={messages}
          loading={loading}
          pendingApproval={pendingApproval}
          submittingApproval={submittingApproval}
          onApproveTool={handleApproveTool}
        />
      </main>

      {/* Floating Scroll-to-Bottom Pill */}
      {showScrollBottom && (
        <button
          type="button"
          onClick={scrollToBottom}
          aria-label="Scroll to bottom"
          className="absolute bottom-36 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/15 bg-[#161d26]/95 px-3 py-1.5 text-xs text-gray-200 shadow-xl backdrop-blur-md transition hover:border-sky-400/40 hover:text-white"
        >
          <ArrowDown size={13} className="text-sky-400" />
          <span>Scroll to bottom</span>
        </button>
      )}

      {/* Sticky Bottom Composer */}
      <footer className="z-10 shrink-0 bg-gradient-to-t from-[#0b1016] via-[#0b1016] to-transparent pt-1">
        <ChatComposer
          streaming={streaming}
          disabled={loading || Boolean(pendingApproval)}
          mode={currentMode}
          onModeChange={setCurrentMode}
          onSend={sendMessage}
          onStop={stopGeneration}
          placeholder={
            pendingApproval
              ? 'Approve or reject the pending action above...'
              : currentMode === 'Research'
                ? 'Ask NOVA to research something...'
                : 'Message NOVA...'
          }
        />
      </footer>
    </div>
  )
}
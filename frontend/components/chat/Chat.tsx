// components/chat/Chat.tsx

'use client'

import { useEffect, useRef, useState } from 'react'
import { AlertCircle, Sparkles } from 'lucide-react'

import { chatApi } from '@/lib/api/chat'
import type {AgentEvent,ChatMessage,ChatMode,SendMessageRequest,} from '@/lib/api/types'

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
  // --------------------
  // State
  // --------------------

  const [chatId, setChatId] = useState<string | null>(initialChatId)
  const [currentMode, setCurrentMode] = useState<ChatMode>(mode)

  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [streaming, setStreaming] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // --------------------
  // Refs
  // --------------------

  const runIdRef = useRef<string | null>(null)
  const requestIdRef = useRef(0)
  const cancelRequestedRef = useRef(false)

  const abortControllerRef = useRef<AbortController | null>(null)
  const closeStreamRef = useRef<(() => void) | null>(null)

  // --------------------
  // Helpers
  // --------------------

  function closeStream() {
    closeStreamRef.current?.()
    closeStreamRef.current = null

    abortControllerRef.current?.abort()
    abortControllerRef.current = null
  }

  function finishRun() {
    setStreaming(false)

    setMessages(current =>
      current.map(message =>
        message.streaming
          ? { ...message, streaming: false }
          : message,
      ),
    )

    runIdRef.current = null
    cancelRequestedRef.current = false

    closeStream()
  }

  function updateLastAssistant(
    update: (message: ChatMessage) => ChatMessage,
  ) {
    setMessages(current => {
      let index = -1

      for (let i = current.length - 1; i >= 0; i--) {
        if (current[i].role === 'assistant') {
          index = i
          break
        }
      }

      if (index === -1) return current

      return current.map((message, i) =>
        i === index ? update(message) : message,
      )
    })
  }

  // --------------------
  // Handle SSE events
  // --------------------

  function handleEvent(event: AgentEvent) {
    if (event.run_id !== runIdRef.current) return

    // Append assistant response tokens.
    if (event.type === 'message_delta') {
      if (!event.delta) return

      updateLastAssistant(message => ({
        ...message,
        content: message.content + event.delta,
      }))

      return
    }

    // Agent tokens are too frequent for the activity timeline.
    if (event.type === 'agent_token') return

    // Store execution events for the activity timeline.
    updateLastAssistant(message => ({
      ...message,
      events: [...message.events, event],
    }))

    // Handle backend errors.
    if (event.type === 'error') {
      setError(event.message)
    }

    // Finish when the backend reports a terminal event.
    if (
      event.type === 'run_complete' ||
      event.type === 'run_cancelled' ||
      event.type === 'error'
    ) {
      finishRun()
    }
  }

  // --------------------
  // Send message
  // --------------------

  async function sendMessage(message: string) {
    const text = message.trim()

    if (!text || streaming || loading) return

    const requestId = ++requestIdRef.current

    cancelRequestedRef.current = false
    setError(null)

    // Show the user message and an empty assistant message immediately.
    setMessages(current => [
      ...current,
      createMessage('user', text),
      createMessage('assistant', '', true),
    ])

    setStreaming(true)

    const request: SendMessageRequest = {
      message: text,
      chat_id: chatId ?? undefined,
      project_id: projectId ?? undefined,
      agent_id: agentId || undefined,
      model_id: modelId || undefined,
      mode: currentMode,
      tool_ids: toolIds,
      connector_ids: connectorIds,
      file_ids: fileIds,
    }

    try {
      // 1. Start the backend run.
      const result = await chatApi.start(request)

      if (requestId !== requestIdRef.current) return

      if (!result.chat_id || !result.run_id) {
        throw new Error('Invalid response from the start chat endpoint.')
      }

      setChatId(result.chat_id)
      runIdRef.current = result.run_id

      onChatChanged?.()

      // Stop may have been clicked while the start request was pending.
      if (cancelRequestedRef.current) {
        await chatApi.cancel(result.chat_id, result.run_id)
        finishRun()
        return
      }

      // 2. Connect to the backend event stream.
      const controller = new AbortController()
      abortControllerRef.current = controller

      const response = await chatApi.stream(
        result.chat_id,
        result.run_id,
        controller.signal,
      )

      if (requestId !== requestIdRef.current) return

      // 3. Read incoming events.
      closeStreamRef.current = connectSSE(
        response,
        {
          onEvent: handleEvent,
          onError: cause => {
            if (requestId !== requestIdRef.current) return

            setError(cause.message)
            finishRun()
          },
        },
        controller.signal,
      )
    } catch (cause) {
      if (requestId !== requestIdRef.current) return

      // An aborted stream is an intentional stop, not an error.
      if (abortControllerRef.current?.signal.aborted) return

      setError(
        cause instanceof Error
          ? cause.message
          : 'Unable to send message.',
      )

      finishRun()
    }
  }

  // --------------------
  // Stop generation
  // --------------------

  async function stopGeneration() {
    cancelRequestedRef.current = true

    const currentChatId = chatId
    const currentRunId = runIdRef.current

    // No run ID yet: sendMessage() will cancel it as soon as start returns.
    if (!currentChatId || !currentRunId) return

    // Ignore any more events from this run.
    requestIdRef.current++

    // Stop the frontend stream immediately.
    finishRun()

    // Cancel the actual backend execution.
    try {
      await chatApi.cancel(currentChatId, currentRunId)
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Unable to cancel backend execution.',
      )
    }
  }

  // --------------------
  // Load conversation
  // --------------------

  useEffect(() => {
    if (!initialChatId) {
      setChatId(null)
      setMessages([])
      setLoading(false)
      return
    }

    const controller = new AbortController()

    async function loadConversation() {
      setLoading(true)
      setError(null)

      try {
        const conversation = await chatApi.get(
          initialChatId!,
          controller.signal,
        )

        if (controller.signal.aborted) return

        setChatId(conversation.id)

        setMessages(
          conversation.messages.map(message => ({
            id: message.id,
            role: message.role,
            content: message.content,
            createdAt: message.created_at,
            streaming: false,
            events: [],
          })),
        )
      } catch (cause) {
        if (!controller.signal.aborted) {
          setError(
            cause instanceof Error
              ? cause.message
              : 'Unable to load conversation.',
          )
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

  // --------------------
  // Cleanup
  // --------------------

  useEffect(() => {
    return () => {
      requestIdRef.current++
      closeStream()
    }
  }, [])

  // --------------------
  // UI
  // --------------------

  return (
    <div className="
      flex h-full min-h-0 flex-col overflow-hidden
      bg-[#0b1016] text-gray-100
    ">
      {/* Header */}
      <header className="
        flex shrink-0 items-center justify-between
        border-b border-white/[0.06]
        px-5 py-3 sm:px-8
      ">
        <div className="flex items-center gap-3">
          <div className="
            flex h-9 w-9 items-center justify-center
            rounded-xl border border-sky-400/20
            bg-sky-400/[0.08]
          ">
            <Sparkles size={17} className="text-sky-400" />
          </div>

          <div>
            <h1 className="text-sm font-semibold tracking-wide">
              NOVA
            </h1>

            <p className="text-[10px] text-gray-500">
              {currentMode === 'Research'
                ? 'Research workspace'
                : 'AI assistant'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className={`
            h-1.5 w-1.5 rounded-full
            ${streaming ? 'animate-pulse bg-emerald-400' : 'bg-gray-600'}
          `} />

          <span className="text-[11px] text-gray-500">
            {streaming ? 'Working' : 'Ready'}
          </span>
        </div>
      </header>

      {/* Error */}
      {error && (
        <div className="
          mx-auto mt-3 flex w-[calc(100%-2rem)]
          max-w-4xl items-center gap-2
          rounded-lg border border-red-400/20
          bg-red-400/[0.06] px-3 py-2.5
          text-xs text-red-300
        ">
          <AlertCircle size={14} className="shrink-0" />

          <span className="flex-1 break-words">
            {error}
          </span>

          <button
            onClick={() => setError(null)}
            className="text-red-300/70 hover:text-red-200"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Messages */}
      <main className="min-h-0 flex-1 overflow-y-auto">
        <ChatMessages
          messages={messages}
          loading={loading}
        />
      </main>

      {/* Composer */}
      <footer className="
        shrink-0 border-t border-white/[0.05]
        bg-[#0b1016]/95 pt-3
      ">
        <ChatComposer
          streaming={streaming}
          disabled={loading}
          onSend={sendMessage}
          onStop={stopGeneration}
          placeholder={
            currentMode === 'Research'
              ? 'Ask NOVA to research something...'
              : 'Message NOVA...'
          }
        />

        <div className="
          mx-auto flex max-w-4xl justify-center
          gap-2 px-4 pb-2
        ">
          {(['Chat', 'Research'] as const).map(item => (
            <button
              key={item}
              disabled={streaming}
              onClick={() => setCurrentMode(item)}
              className={`
                rounded-md px-3 py-1 text-[10px] transition
                ${currentMode === item
                  ? 'bg-sky-400/10 text-sky-300'
                  : 'text-gray-600 hover:text-gray-300'
                }
              `}
            >
              {item}
            </button>
          ))}
        </div>
      </footer>
    </div>
  )
}

'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  AgentEvent,
  ChatMessage,
  StartChatRequest,
  StartChatResponse,
} from './types'
import { connectSSE } from './sse'

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || ''
).replace(/\/$/, '')

function apiUrl(path: string) {
  return `${API_URL}${path}`
}

function createId() {
  return crypto.randomUUID()
}

function createMessage(
  role: 'user' | 'assistant',
  content: string,
  streaming = false,
): ChatMessage {
  return {
    id: createId(),
    role,
    content,
    createdAt: new Date().toISOString(),
    streaming,
    events: [],
  }
}

type UseChatOptions = {
  initialChatId?: string | null
  onChatChanged?: () => void
}

export function useChat({
  initialChatId = null,
  onChatChanged,
}: UseChatOptions = {}) {
  const [chatId, setChatId] = useState<string | null>(initialChatId)
  const [runId, setRunId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [streaming, setStreaming] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const runIdRef = useRef<string | null>(null)
  const stopRef = useRef<(() => void) | null>(null)
  const requestRef = useRef(0)
  const onChatChangedRef = useRef(onChatChanged)

  useEffect(() => {
    onChatChangedRef.current = onChatChanged
  }, [onChatChanged])

  const stopStream = useCallback(() => {
    stopRef.current?.()
    stopRef.current = null
  }, [])

  const finishRun = useCallback(() => {
    setStreaming(false)

    setMessages(current =>
      current.map(message =>
        message.streaming
          ? { ...message, streaming: false }
          : message
      )
    )

    runIdRef.current = null
    setRunId(null)

    stopStream()
  }, [stopStream])

  // --------------------------------------------------
  // SSE EVENT HANDLER
  // --------------------------------------------------

  const handleEvent = useCallback((event: AgentEvent) => {
    if (event.run_id !== runIdRef.current) return

    // 1. Stream the actual assistant response.
    if (event.type === 'message_delta') {
      if (!event.delta) return

      setMessages(current => {
        const index = current.findLastIndex(
          message => message.role === 'assistant' && message.streaming
        )

        if (index === -1) return current

        const target = current[index]

        return [
          ...current.slice(0, index),
          {
            ...target,
            content: target.content + event.delta,
          },
          ...current.slice(index + 1),
        ]
      })

      return
    }
    if (event.type === 'response_started') {
        setMessages(current => {
            const index = current.findLastIndex(
            message => message.role === 'assistant' && message.streaming
            )

            if (index === -1) return current

            const target = current[index]

            return [
            ...current.slice(0, index),
            {
                ...target,
                events: [...target.events, event],
            },
            ...current.slice(index + 1),
            ]
        })

        return
        }

    // Agent tokens can arrive very frequently.
    // Keep them out of the main activity timeline.
    if (event.type === 'agent_token') return

    // 2. Add execution events to the assistant message.
    setMessages(current => {
      const index = current.findLastIndex(
        message => message.role === 'assistant'
      )

      if (index === -1) return current

      const target = current[index]

      return [
        ...current.slice(0, index),
        {
          ...target,
          events: [...target.events, event],
        },
        ...current.slice(index + 1),
      ]
    })

    // 3. Finish lifecycle events.
    if (
      event.type === 'run_complete' ||
      event.type === 'run_cancelled' ||
      event.type === 'error'
    ) {
      if (event.type === 'error') {
        setError(event.message)
      }

      finishRun()
    }
  }, [finishRun])

  // --------------------------------------------------
  // SEND MESSAGE
  // --------------------------------------------------

  const send = useCallback(async (
    message: string,
    config: Omit<StartChatRequest, 'message' | 'chat_id'>,
  ) => {
    const trimmed = message.trim()

    if (!trimmed || streaming || loading) return

    const request = ++requestRef.current

    setError(null)

    // Immediately show both messages.
    setMessages(current => [
      ...current,
      createMessage('user', trimmed),
      createMessage('assistant', '', true),
    ])

    setStreaming(true)

    try {
      const token = localStorage.getItem('nova_token')

      if (!token) {
        throw new Error('Authentication token not found.')
      }

      // STEP 1: Start backend execution.
      const response = await fetch(apiUrl('/api/chat/start_chat'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        credentials: 'include',
        body: JSON.stringify({
          ...config,
          message: trimmed,
          chat_id: chatId ?? undefined,
        } satisfies StartChatRequest),
      })

      if (!response.ok) {
        const body = await response.text()
        throw new Error(
          `Unable to start chat (${response.status}): ${body}`
        )
      }

      const result = await response.json() as StartChatResponse

      if (!result.chat_id || !result.run_id) {
        throw new Error('Invalid response from start_chat endpoint.')
      }

      if (request !== requestRef.current) return

      // STEP 2: Save identifiers.
      setChatId(result.chat_id)

      runIdRef.current = result.run_id
      setRunId(result.run_id)

      onChatChangedRef.current?.()

      // STEP 3: Connect to backend SSE.
      const streamUrl =
        apiUrl(`/api/chat/${encodeURIComponent(result.chat_id)}/stream`) +
        `?run_id=${encodeURIComponent(result.run_id)}`

      stopStream()

      stopRef.current = connectSSE(streamUrl, {
        onEvent: handleEvent,

        onError: cause => {
          if (request !== requestRef.current) return

          setError(cause.message)
          finishRun()
        },
      })

    } catch (cause) {
      if (request !== requestRef.current) return

      setError(
        cause instanceof Error
          ? cause.message
          : 'Unable to send message.'
      )

      finishRun()
    }
  }, [
    chatId,
    streaming,
    loading,
    handleEvent,
    finishRun,
    stopStream,
  ])

  // --------------------------------------------------
  // STOP GENERATION
  // --------------------------------------------------

  const stop = useCallback(async () => {
    const currentChat = chatId
    const currentRun = runIdRef.current

    requestRef.current++

    finishRun()

    if (!currentChat || !currentRun) return

    try {
      const token = localStorage.getItem('nova_token')

      await fetch(
        apiUrl(`/api/chat/${encodeURIComponent(currentChat)}/cancel`),
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          credentials: 'include',
          body: JSON.stringify({
            run_id: currentRun,
          }),
        }
      )
    } catch {
      setError('Unable to cancel the backend execution.')
    }
  }, [chatId, finishRun])

  // --------------------------------------------------
  // LOAD EXISTING CHAT
  // --------------------------------------------------

  useEffect(() => {
    if (!initialChatId) {
      setChatId(null)
      setMessages([])
      return
    }

    const controller = new AbortController()

    const loadChat = async () => {
      setLoading(true)
      setError(null)

      try {
        const token = localStorage.getItem('nova_token')

        const response = await fetch(
          apiUrl(`/api/chats/${encodeURIComponent(initialChatId)}`),
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
            credentials: 'include',
            signal: controller.signal,
          }
        )

        if (!response.ok) {
          throw new Error('Unable to load conversation.')
        }

        const data = await response.json()

        if (controller.signal.aborted) return

        setChatId(data.id)

        setMessages(
          (data.messages ?? []).map((message: {
            id: string
            role: 'user' | 'assistant'
            content: string
            created_at: string
          }) => ({
            id: message.id,
            role: message.role,
            content: message.content,
            createdAt: message.created_at,
            events: [],
          }))
        )

      } catch (cause) {
        if (!controller.signal.aborted) {
          setError(
            cause instanceof Error
              ? cause.message
              : 'Unable to load conversation.'
          )
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    void loadChat()

    return () => controller.abort()
  }, [initialChatId])

  // --------------------------------------------------
  // NEW CHAT
  // --------------------------------------------------

  const newChat = useCallback(() => {
    requestRef.current++

    stopStream()

    runIdRef.current = null

    setChatId(null)
    setRunId(null)
    setMessages([])
    setStreaming(false)
    setLoading(false)
    setError(null)
  }, [stopStream])

  useEffect(() => {
    return () => {
      requestRef.current++
      stopStream()
    }
  }, [stopStream])

  return {
    chatId,
    runId,
    messages,
    streaming,
    loading,
    error,
    setError,
    send,
    stop,
    newChat,
  }
}

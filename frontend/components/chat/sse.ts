
import type { AgentEvent } from './types'

type SSECallbacks = {
  onEvent: (event: AgentEvent) => void
  onError: (error: Error) => void
  onClose?: () => void
}

const EVENT_TYPES = new Set([
  'run_start',
  'execution_mode',

  'response_started',
  'response_completed',

  'supervisor_started',
  'supervisor_completed',

  'agent_start',
  'agent_token',
  'agent_end',
  'agent_node_completed',
  'agent_custom_event',

  'tool_start',
  'tool_end',

  'message_delta',
  'human_approval_required',

  'node_completed',
  'run_cancelled',
  'error',
  'run_complete',
])

function parseEvent(block: string): AgentEvent | null {
  const data = block
    .split(/\r?\n/)
    .filter(line => line.startsWith('data:'))
    .map(line => line.slice(5).replace(/^ /, ''))
    .join('\n')

  if (!data.trim()) return null

  let parsed: unknown

  try {
    parsed = JSON.parse(data)
  } catch {
    throw new Error(`Invalid SSE JSON: ${data.slice(0, 150)}`)
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !('type' in parsed) ||
    !('run_id' in parsed)
  ) {
    throw new Error('Invalid agent event structure.')
  }

  const event = parsed as Record<string, unknown>

  if (
    typeof event.type !== 'string' ||
    !EVENT_TYPES.has(event.type) ||
    typeof event.run_id !== 'string'
  ) {
    throw new Error(`Unsupported agent event: ${String(event.type)}`)
  }

  return event as AgentEvent
}

export function connectSSE(
  url: string,
  callbacks: SSECallbacks,
  externalSignal?: AbortSignal,
): () => void {
  const controller = new AbortController()

  let completed = false
  let closed = false

  const abort = () => controller.abort()

  if (externalSignal?.aborted) {
    controller.abort()
  } else {
    externalSignal?.addEventListener('abort', abort, { once: true })
  }

  const close = () => {
    if (closed) return
    closed = true
    externalSignal?.removeEventListener('abort', abort)
    callbacks.onClose?.()
  }

  async function connect() {
    try {
      const token = localStorage.getItem('nova_token')

      if (!token) {
        throw new Error('Authentication token not found.')
      }

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'text/event-stream',
          'Cache-Control': 'no-cache',
        },
        credentials: 'include',
        signal: controller.signal,
        cache: 'no-store',
      })

      if (!response.ok) {
        const body = await response.text().catch(() => '')
        throw new Error(
          `Stream failed (${response.status}): ${body || response.statusText}`
        )
      }

      if (!response.body) {
        throw new Error('The server did not provide a readable stream.')
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()

      let buffer = ''

        const processBuffer = (flush = false) => {
            const blocks = buffer.split(/\r?\n\r?\n/)

            const remaining = flush ? '' : blocks.pop() ?? ''

            if (flush && blocks.length === 1 && blocks[0].trim()) {
                // The final event may not have a trailing blank line.
            }

            buffer = remaining

            for (const block of blocks) {
                if (!block.trim()) continue

                const event = parseEvent(block)
                if (!event) continue

                callbacks.onEvent(event)

                if (
                event.type === 'run_complete' ||
                event.type === 'run_cancelled' ||
                event.type === 'error'
                ) {
                completed = true
                }
            }

            if (flush && remaining.trim()) {
                const event = parseEvent(remaining)

                if (event) {
                callbacks.onEvent(event)

                if (
                    event.type === 'run_complete' ||
                    event.type === 'run_cancelled' ||
                    event.type === 'error'
                ) {
                    completed = true
                }
                }
            }
            }

      while (!controller.signal.aborted) {
        const { value, done } = await reader.read()

        if (done) break

        buffer += decoder.decode(value, { stream: true })
        processBuffer()
      }

      buffer += decoder.decode()
      processBuffer(true)

      if (!completed && !controller.signal.aborted) {
        throw new Error('Stream ended before the run completed.')
      }

    } catch (cause) {
      if (!controller.signal.aborted) {
        callbacks.onError(
          cause instanceof Error
            ? cause
            : new Error('Unable to connect to the agent stream.')
        )
      }
    } finally {
      close()
    }
  }

  void connect()

  return () => {
    controller.abort()
    close()
  }
}

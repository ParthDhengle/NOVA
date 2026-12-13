import type { AgentEvent } from '@/lib/api/types'

type SSEHandlers = {
  onEvent: (event: AgentEvent) => void
  onError: (error: Error) => void
  onClose?: () => void
}

export function connectSSE(
  response: Response,
  handlers: SSEHandlers,
  signal: AbortSignal,
): () => void {
  const reader = response.body?.getReader()

  if (!reader) {
    handlers.onError(new Error('The server returned an empty event stream.'))
    return () => {}
  }

  const streamReader: ReadableStreamDefaultReader<Uint8Array> = reader
  const decoder = new TextDecoder()
  let buffer = ''
  let stopped = false

  function processEvent(block: string) {
    const data = block
      .split(/\r?\n/)
      .filter(line => line.startsWith('data:'))
      .map(line => line.slice(5).trim())
      .join('\n')

    if (!data) return

    try {
      const event = JSON.parse(data) as AgentEvent
      handlers.onEvent(event)
    } catch {
      handlers.onError(new Error('Received an invalid event from the server.'))
    }
  }

  async function readStream() {
    try {
      while (!stopped && !signal.aborted) {
        const { value, done } = await streamReader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })

        const blocks = buffer.split(/\r?\n\r?\n/)
        buffer = blocks.pop() ?? ''

        for (const block of blocks) {
          processEvent(block)
        }
      }

      if (buffer.trim() && !stopped && !signal.aborted) {
        processEvent(buffer)
      }
    } catch (error) {
      if (!signal.aborted && !stopped) {
        handlers.onError(
          error instanceof Error ? error : new Error('The event stream failed.'),
        )
      }
    } finally {
      streamReader.releaseLock()
      if (!signal.aborted && !stopped) {
        handlers.onClose?.()
      }
    }
  }

  void readStream()

  return () => {
    stopped = true
    void streamReader.cancel().catch(() => {})
  }
}
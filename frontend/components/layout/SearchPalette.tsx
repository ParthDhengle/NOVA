'use client'

import { useEffect, useState } from 'react'
import { MessageSquare, Search, Zap } from 'lucide-react'
import { searchApi } from '@/lib/api/search'
import type { SearchResult } from '@/lib/api/types'
import type { Route } from '@/lib/types/route'

type Props = {
  close: () => void
  navigate: (r: Route) => void
  onSelectChat: (id: string) => void
  onNewChat: () => void
}

const COMMANDS: [string, Route][] = [
  ['New Chat', 'chat'],
  ['Open Projects', 'projects'],
  ['Open Connectors', 'connectors'],
  ['Open Personalization', 'personalization'],
  ['Open Settings', 'settings'],
]

export function SearchPalette({
  close,
  navigate,
  onSelectChat,
  onNewChat,
}: Props) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [retryCount, setRetryCount] = useState(0)

  // Close on Escape key
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [close])

  useEffect(() => {
    if (!query.trim()) {
      setResults([])
      setError(null)
      return
    }
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    searchApi
      .search(query.trim(), controller.signal)
      .then(setResults)
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(cause instanceof Error ? cause.message : 'Search failed.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [query, retryCount])

  const selectResult = (result: SearchResult) => {
    close()
    if (result.type === 'chat') {
      onSelectChat(result.resource_id)
      navigate('chat')
    } else if (result.type === 'project') {
      navigate('projects')
    } else if (result.type === 'connector') {
      navigate('connectors')
    }
  }

  return (
    <div
      onMouseDown={close}
      className="fixed inset-0 z-50 grid place-items-start justify-center bg-black/60 pt-[15vh] backdrop-blur-xs"
    >
      <div
        onMouseDown={event => event.stopPropagation()}
        className="w-[min(590px,calc(100vw-32px))] animate-[fadeIn_0.15s_ease-out] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--panel)] shadow-[0_20px_70px_rgba(0,0,0,0.7)]"
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--border)] px-3.5 py-3">
          <Search size={16} className="shrink-0 text-[var(--muted)]" />
          <input
            autoFocus
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Search conversations and commands"
            className="flex-1 bg-transparent text-sm text-[var(--foreground)] outline-none placeholder:text-[var(--muted)]"
          />
          <kbd className="rounded bg-[var(--panel2)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--muted)]">
            ESC
          </kbd>
        </div>

        {query ? (
          <div className="max-h-80 space-y-0.5 overflow-y-auto p-2">
            {loading && (
              <p className="py-5 text-center text-xs text-[var(--muted)]">
                Searching…
              </p>
            )}
            {error && (
              <div
                role="alert"
                className="flex items-center justify-between px-3 py-2 text-xs text-[var(--danger)]"
              >
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => setRetryCount(count => count + 1)}
                  className="rounded border border-[var(--border)] px-2 py-0.5 text-[var(--foreground)] hover:bg-[var(--panel2)]"
                >
                  Retry
                </button>
              </div>
            )}
            {!loading &&
              !error &&
              results.map(result => (
                <button
                  key={`${result.type}-${result.id}`}
                  type="button"
                  onClick={() => selectResult(result)}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-left text-xs text-[var(--foreground)] transition hover:bg-[var(--panel2)]"
                >
                  <MessageSquare size={15} className="shrink-0 text-[var(--accent)]" />
                  <span className="flex-1 truncate">{result.title}</span>
                  <small className="text-[11px] text-[var(--muted)] capitalize">
                    {result.type}
                  </small>
                </button>
              ))}
            {!loading && !error && results.length === 0 && (
              <p className="py-5 text-center text-xs text-[var(--muted)]">
                No results found.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-0.5 p-2">
            {COMMANDS.map(([label, route]) => (
              <button
                key={label}
                type="button"
                onClick={() => {
                  close()
                  if (route === 'chat') onNewChat()
                  else navigate(route)
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-left text-xs text-[var(--foreground)] transition hover:bg-[var(--panel2)]"
              >
                <Zap size={15} className="shrink-0 text-[var(--accent)]" />
                <span className="flex-1">{label}</span>
                <small className="text-[11px] text-[var(--muted)]">Command</small>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
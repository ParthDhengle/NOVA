'use client'

import { useCallback, useEffect, useState } from 'react'
import { Check, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react'
import { ApiError } from '@/lib/api/client'
import { personalizationApi } from '@/lib/api/personalization'
import type { Memory, Personalization } from '@/lib/api/types'
import { Toggle } from '@/components/common/Toggle'

export function PersonalizationPage() {
  const [preferences, setPreferences] = useState<Personalization | null>(null)
  const [memories, setMemories] = useState<Memory[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)

  const load = useCallback(() => {
    setLoading(true)
    setError(null)
    Promise.all([personalizationApi.get(), personalizationApi.listMemories()])
      .then(([data, items]) => {
        setPreferences(data)
        setMemories(items)
      })
      .catch((cause: unknown) =>
        setError(
          cause instanceof ApiError
            ? cause.message
            : 'Unable to load personalization.',
        ),
      )
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
  }, [load, retry])

  const save = async (next: Personalization) => {
    setSaving(true)
    setError(null)
    try {
      setPreferences(await personalizationApi.save(next))
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to save preferences.',
      )
    } finally {
      setSaving(false)
    }
  }

  const updateMemory = async (memory: Memory) => {
    const text = window.prompt('Edit memory', memory.text)?.trim()
    if (!text || text === memory.text) return
    try {
      const updated = await personalizationApi.updateMemory(memory.id, text)
      setMemories(current =>
        current.map(item => (item.id === updated.id ? updated : item)),
      )
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to update memory.',
      )
    }
  }

  const addMemory = async () => {
    const text = window.prompt('What should NOVA remember?')?.trim()
    if (!text) return
    try {
      const memory = await personalizationApi.createMemory(text)
      setMemories(current => [...current, memory])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to add memory.')
    }
  }

  const deleteMemory = async (id: string) => {
    try {
      await personalizationApi.deleteMemory(id)
      setMemories(current => current.filter(memory => memory.id !== id))
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to delete memory.',
      )
    }
  }

  const clearMemory = async () => {
    if (!window.confirm('Clear all saved memories?')) return
    try {
      await personalizationApi.clearMemories()
      setMemories([])
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to clear memory.',
      )
    }
  }

  const setValue = <K extends keyof Personalization>(
    key: K,
    value: Personalization[K],
  ) => {
    setPreferences(current => (current ? { ...current, [key]: value } : current))
  }

  return (
    <div className="mx-auto max-w-[1050px] px-5 py-7 sm:px-10 sm:py-9">
      <header className="mb-7 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <span className="text-[10px] font-bold tracking-[0.12em] text-[var(--muted)] uppercase">
            Your preferences
          </span>
          <h1 className="mt-1.5 mb-1 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl">
            Personalization
          </h1>
          <p className="text-xs text-[var(--muted)] sm:text-sm">
            Make NOVA respond the way you work best.
          </p>
        </div>

        <button
          type="button"
          disabled={!preferences || saving}
          onClick={() => preferences && void save(preferences)}
          className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-xs font-bold text-[#071016] transition hover:brightness-110 disabled:opacity-50"
        >
          <Check size={15} strokeWidth={2.5} />
          <span>{saving ? 'Saving…' : 'Save'}</span>
        </button>
      </header>

      {error && (
        <div
          role="alert"
          className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-[var(--danger)]/40 bg-[var(--panel)] px-3.5 py-2.5 text-xs text-[var(--danger)]"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setRetry(value => value + 1)}
            className="rounded-lg border border-[var(--border)] px-2.5 py-1 text-[var(--foreground)] hover:bg-[var(--panel2)]"
          >
            Retry
          </button>
        </div>
      )}

      {loading && (
        <p className="py-4 text-xs text-[var(--muted)]">
          Loading personalization…
        </p>
      )}

      {!loading && preferences && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* AI Instructions */}
          <section className="flex flex-col rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
            <div className="mb-2 flex items-center gap-2 text-sm font-bold text-[var(--foreground)]">
              <Sparkles size={16} className="text-[var(--accent)]" />
              <span>AI instructions</span>
            </div>
            <p className="mb-3 text-xs text-[var(--muted)]">
              How should the AI respond?
            </p>
            <textarea
              value={preferences.instructions}
              onChange={event => setValue('instructions', event.target.value)}
              className="min-h-[150px] w-full flex-1 resize-y rounded-lg border border-[var(--border)] bg-[var(--background)] p-3 text-sm text-[var(--foreground)] outline-none focus:border-[var(--accent)]"
            />
            <button
              type="button"
              disabled={saving}
              onClick={() => void save(preferences)}
              className="mt-3.5 inline-flex h-9 w-fit items-center justify-center rounded-lg bg-[var(--accent)] px-4 text-xs font-bold text-[#071016] transition hover:brightness-110 disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save instructions'}
            </button>
          </section>

          {/* Memory */}
          <section className="flex flex-col rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[var(--foreground)]">
              <Sparkles size={16} className="text-[var(--accent)]" />
              <span>Memory</span>
              <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                {memories.length}
              </span>
              <div className="ml-auto">
                <Toggle
                  checked={preferences.memory_enabled}
                  label="Enable memory"
                  onChange={value => {
                    const next = { ...preferences, memory_enabled: value }
                    setPreferences(next)
                    void save(next)
                  }}
                />
              </div>
            </div>

            <div className="max-h-[260px] flex-1 overflow-y-auto">
              {memories.map(memory => (
                <div
                  key={memory.id}
                  className="flex items-center justify-between gap-2 border-t border-[var(--border)] py-3 first:border-t-0"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-xs text-[var(--foreground)]">
                    <span className="break-words">{memory.text}</span>
                    <small className="text-[11px] text-[var(--muted)]">
                      Added {new Date(memory.created_at).toLocaleDateString()}
                    </small>
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      aria-label="Edit memory"
                      onClick={() => void updateMemory(memory)}
                      className="grid h-7 w-7 place-items-center rounded-lg text-[var(--muted)] transition hover:bg-[var(--panel2)] hover:text-[var(--foreground)]"
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      aria-label="Delete memory"
                      onClick={() => void deleteMemory(memory.id)}
                      className="grid h-7 w-7 place-items-center rounded-lg text-[var(--muted)] transition hover:bg-[var(--panel2)] hover:text-[var(--danger)]"
                    >
                      <Trash2 size={14} />
                    </button>
                  </span>
                </div>
              ))}
              {memories.length === 0 && (
                <p className="py-6 text-center text-xs text-[var(--muted)]">
                  No saved memories.
                </p>
              )}
            </div>

            <div className="mt-3 space-y-2 pt-2">
              <button
                type="button"
                onClick={() => void addMemory()}
                className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] text-xs font-medium text-[var(--foreground)] transition hover:bg-[var(--panel2)]"
              >
                <Plus size={14} />
                <span>Add memory</span>
              </button>
              <button
                type="button"
                disabled={memories.length === 0}
                onClick={() => void clearMemory()}
                className="flex h-9 w-full items-center justify-center rounded-lg border border-[var(--danger)]/40 text-xs font-medium text-[var(--danger)] transition hover:bg-[var(--danger)]/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Clear all memory
              </button>
            </div>
          </section>

          {/* Response Preferences */}
          <section className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 md:col-span-2">
            <div className="mb-2 text-sm font-bold text-[var(--foreground)]">
              Response preferences
            </div>

            <PreferenceSelect
              label="Response length"
              help="Choose your default preference"
              value={preferences.response_length}
              options={['Concise', 'Balanced', 'Detailed']}
              onChange={value =>
                setValue(
                  'response_length',
                  value as Personalization['response_length'],
                )
              }
            />
            <PreferenceSelect
              label="Tone"
              help="Choose your default preference"
              value={preferences.tone}
              options={['Professional', 'Friendly', 'Direct']}
              onChange={value =>
                setValue('tone', value as Personalization['tone'])
              }
            />
            <PreferenceSelect
              label="Technical depth"
              help="Choose your default preference"
              value={preferences.technical_depth}
              options={['Simple', 'Advanced', 'Expert']}
              onChange={value =>
                setValue(
                  'technical_depth',
                  value as Personalization['technical_depth'],
                )
              }
            />
            <label className="flex items-center justify-between gap-4 border-t border-[var(--border)] py-3.5">
              <span>
                <b className="text-xs font-semibold text-[var(--foreground)]">
                  Language
                </b>
                <small className="mt-0.5 block text-[11px] text-[var(--muted)]">
                  Choose your default preference
                </small>
              </span>
              <input
                value={preferences.language}
                onChange={event => setValue('language', event.target.value)}
                className="w-40 rounded-lg border border-[var(--border)] bg-[var(--panel2)] px-2.5 py-1.5 text-xs text-[var(--foreground)] outline-none focus:border-[var(--accent)]"
              />
            </label>
          </section>
        </div>
      )}
    </div>
  )
}

function PreferenceSelect({
  label,
  help,
  value,
  options,
  onChange,
}: {
  label: string
  help: string
  value: string
  options: string[]
  onChange: (value: string) => void
}) {
  return (
    <label className="flex items-center justify-between gap-4 border-t border-[var(--border)] py-3.5 first:of-type:border-t-0">
      <span>
        <b className="text-xs font-semibold text-[var(--foreground)]">{label}</b>
        <small className="mt-0.5 block text-[11px] text-[var(--muted)]">
          {help}
        </small>
      </span>
      <select
        value={value}
        onChange={event => onChange(event.target.value)}
        className="w-40 rounded-lg border border-[var(--border)] bg-[var(--panel2)] px-2.5 py-1.5 text-xs text-[var(--foreground)] outline-none focus:border-[var(--accent)]"
      >
        {options.map(option => (
          <option key={option}>{option}</option>
        ))}
      </select>
    </label>
  )
}
'use client'

import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '@/lib/api/client'
import { agentsApi } from '@/lib/api/agents'
import { modelsApi } from '@/lib/api/models'
import { settingsApi } from '@/lib/api/settings'
import type { Agent, AppSettings, Model } from '@/lib/api/types'
import { Toggle } from '@/components/common/Toggle'

const ACCENTS = ['#8ed8ff', '#b9a7ff', '#8ff0c2', '#ffc47a', '#ff9caa']

export function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [agents, setAgents] = useState<Agent[]>([])
  const [models, setModels] = useState<Model[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)

  const load = useCallback(() => {
    setLoading(true)
    setError(null)
    Promise.all([settingsApi.get(), agentsApi.list(), modelsApi.list()])
      .then(([savedSettings, availableAgents, availableModels]) => {
        setSettings(savedSettings)
        setAgents(availableAgents)
        setModels(availableModels)
      })
      .catch((cause: unknown) =>
        setError(
          cause instanceof ApiError
            ? cause.message
            : 'Unable to load settings.',
        ),
      )
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
  }, [load, retry])

  useEffect(() => {
    if (!settings) return
    document.documentElement.dataset.theme = settings.theme.toLowerCase()
    document.documentElement.style.colorScheme =
      settings.theme === 'System' ? 'light dark' : settings.theme.toLowerCase()
    document.documentElement.style.setProperty('--accent', settings.accent_color)
  }, [settings])

  const update = async (patch: Partial<AppSettings>) => {
    if (!settings) return
    const previous = settings
    const next = { ...settings, ...patch }
    setSettings(next)
    setSaving(true)
    setError(null)
    try {
      setSettings(await settingsApi.save(next))
    } catch (cause) {
      setSettings(previous)
      setError(
        cause instanceof Error ? cause.message : 'Unable to save settings.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-[1050px] px-5 py-7 sm:px-10 sm:py-9">
      <header className="mb-7">
        <span className="text-[10px] font-bold tracking-[0.12em] text-[var(--muted)] uppercase">
          Workspace
        </span>
        <h1 className="mt-1.5 mb-1 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl">
          Settings
        </h1>
        <p className="text-xs text-[var(--muted)] sm:text-sm">
          Configure appearance, chat behavior, privacy, and shortcuts.
        </p>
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

      {saving && (
        <p role="status" className="mb-3 text-xs text-[var(--accent)]">
          Saving settings…
        </p>
      )}
      {loading && (
        <p className="py-4 text-xs text-[var(--muted)]">Loading settings…</p>
      )}

      {!loading && settings && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Appearance */}
          <section className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
            <div className="mb-2 text-sm font-bold text-[var(--foreground)]">
              Appearance
            </div>

            <div className="flex items-center justify-between gap-4 py-3.5">
              <span>
                <b className="text-xs font-semibold text-[var(--foreground)]">
                  Theme
                </b>
                <small className="mt-0.5 block text-[11px] text-[var(--muted)]">
                  Choose how NOVA looks
                </small>
              </span>
              <select
                value={settings.theme}
                onChange={event => {
                  if (['Dark', 'Light', 'System'].includes(event.target.value)) {
                    void update({
                      theme: event.target.value as AppSettings['theme'],
                    })
                  }
                }}
                aria-label="Theme"
                className="rounded-lg border border-[var(--border)] bg-[var(--panel2)] px-2.5 py-1.5 text-xs text-[var(--foreground)] outline-none focus:border-[var(--accent)]"
              >
                <option>Dark</option>
                <option>Light</option>
                <option>System</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-[var(--border)] py-3.5">
              <span>
                <b className="text-xs font-semibold text-[var(--foreground)]">
                  Accent color
                </b>
                <small className="mt-0.5 block text-[11px] text-[var(--muted)]">
                  Used for actions, focus, approvals, and highlights
                </small>
              </span>
              <div className="flex items-center gap-2">
                {ACCENTS.map(color => (
                  <button
                    key={color}
                    type="button"
                    style={{ background: color }}
                    onClick={() => void update({ accent_color: color })}
                    aria-label={`Accent ${color}`}
                    className={`h-6 w-6 rounded-full transition ${
                      settings.accent_color === color
                        ? 'ring-2 ring-[var(--foreground)] ring-offset-2 ring-offset-[var(--panel)]'
                        : 'opacity-80 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>
          </section>

          {/* Chat */}
          <section className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
            <div className="mb-2 text-sm font-bold text-[var(--foreground)]">
              Chat
            </div>

            <div className="flex items-center justify-between gap-4 py-3.5">
              <span>
                <b className="text-xs font-semibold text-[var(--foreground)]">
                  Enter to send
                </b>
                <small className="mt-0.5 block text-[11px] text-[var(--muted)]">
                  Press Enter to send messages
                </small>
              </span>
              <Toggle
                checked={settings.enter_to_send}
                label="Enter to send"
                onChange={value => void update({ enter_to_send: value })}
              />
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-[var(--border)] py-3.5">
              <span>
                <b className="text-xs font-semibold text-[var(--foreground)]">
                  Default agent
                </b>
              </span>
              <select
                value={settings.default_agent_id ?? ''}
                onChange={event =>
                  void update({ default_agent_id: event.target.value || null })
                }
                className="max-w-[160px] rounded-lg border border-[var(--border)] bg-[var(--panel2)] px-2.5 py-1.5 text-xs text-[var(--foreground)] outline-none focus:border-[var(--accent)]"
              >
                <option value="">Use system default</option>
                {agents.map(agent => (
                  <option key={agent.id} value={agent.id}>
                    {agent.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-[var(--border)] py-3.5">
              <span>
                <b className="text-xs font-semibold text-[var(--foreground)]">
                  Default model
                </b>
              </span>
              <select
                value={settings.default_model_id ?? ''}
                onChange={event =>
                  void update({ default_model_id: event.target.value || null })
                }
                className="max-w-[160px] rounded-lg border border-[var(--border)] bg-[var(--panel2)] px-2.5 py-1.5 text-xs text-[var(--foreground)] outline-none focus:border-[var(--accent)]"
              >
                <option value="">Use system default</option>
                {models.map(model => (
                  <option key={model.id} value={model.id}>
                    {model.name}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {/* Privacy & Data */}
          <section className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
            <div className="mb-2 text-sm font-bold text-[var(--foreground)]">
              Privacy & data
            </div>
            <PrivacyToggle
              label="Chat history"
              checked={settings.chat_history_enabled}
              onChange={value => void update({ chat_history_enabled: value })}
            />
            <PrivacyToggle
              label="Improve the product"
              checked={settings.product_improvement_enabled}
              onChange={value =>
                void update({ product_improvement_enabled: value })
              }
            />
            <PrivacyToggle
              label="Show source citations"
              checked={settings.source_citations_enabled}
              onChange={value =>
                void update({ source_citations_enabled: value })
              }
            />
          </section>

          {/* Keyboard Shortcuts */}
          <section className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
            <div className="mb-2 text-sm font-bold text-[var(--foreground)]">
              Keyboard shortcuts
            </div>
            <ShortcutRow label="Open command palette" keys="⌘ K" />
            <ShortcutRow label="New chat" keys="⌘ N" />
            <ShortcutRow label="Toggle sidebar" keys="⌘ B" />
          </section>
        </div>
      )}
    </div>
  )
}

function PrivacyToggle({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-t border-[var(--border)] py-3.5 first:of-type:border-t-0">
      <span>
        <b className="text-xs font-semibold text-[var(--foreground)]">{label}</b>
        <small className="mt-0.5 block text-[11px] text-[var(--muted)]">
          Manage this workspace preference
        </small>
      </span>
      <Toggle checked={checked} label={label} onChange={onChange} />
    </div>
  )
}

function ShortcutRow({ label, keys }: { label: string; keys: string }) {
  return (
    <div className="flex items-center justify-between border-t border-[var(--border)] py-3 text-xs text-[var(--foreground)] first:of-type:border-t-0">
      <span>{label}</span>
      <kbd className="rounded bg-[var(--panel2)] px-2 py-0.5 font-mono text-[10px] text-[var(--muted)]">
        {keys}
      </kbd>
    </div>
  )
}
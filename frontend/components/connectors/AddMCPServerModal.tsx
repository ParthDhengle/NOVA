'use client'

import type { Dispatch, FormEvent, SetStateAction } from 'react'
import { AlertTriangle, Info, Loader2, Plus, X } from 'lucide-react'

export type AuthType = 'none' | 'api_key' | 'oauth'

export type CustomMCPConfig = {
  name: string
  description: string
  connection: {
    type: 'url'
    url: string
  }
  authentication: {
    type: AuthType
    api_key?: string
  }
}

interface AddMCPServerModalProps {
  form: CustomMCPConfig
  setForm: Dispatch<SetStateAction<CustomMCPConfig>>
  error: string | null
  submitting: boolean
  onClose: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}

const inputClass =
  'h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 text-sm text-[var(--foreground)] outline-none transition placeholder:text-[var(--muted)] focus:border-[var(--accent)]'

const labelClass = 'text-xs font-medium text-[var(--foreground)]'

export function AddMCPServerModal({
  form,
  setForm,
  error,
  submitting,
  onClose,
  onSubmit,
}: AddMCPServerModalProps) {
  return (
    <form
      onSubmit={onSubmit}
      className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-6 text-[var(--foreground)] shadow-2xl"
    >
      <div className="mb-6 flex items-start justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
            Custom integration
          </p>
          <h2 className="mt-1 text-xl font-semibold">Add MCP server</h2>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Connect an external MCP server.
          </p>
        </div>

        <button type="button" onClick={onClose} disabled={submitting}>
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-4">
        <div className="space-y-1.5">
          <label className={labelClass}>Server name</label>
          <input
            required
            maxLength={100}
            value={form.name}
            onChange={e => setForm({ ...form, name: e.target.value })}
            placeholder="My MCP Server"
            className={inputClass}
          />
        </div>

        <div className="space-y-1.5">
          <label className={labelClass}>Description</label>
          <input
            maxLength={500}
            value={form.description}
            onChange={e =>
              setForm({ ...form, description: e.target.value })
            }
            placeholder="What does this server do?"
            className={inputClass}
          />
        </div>

        <div className="space-y-1.5">
          <label className={labelClass}>MCP server URL</label>
          <input
            type="url"
            required
            value={form.connection.url}
            onChange={e =>
              setForm({
                ...form,
                connection: {
                  ...form.connection,
                  url: e.target.value,
                },
              })
            }
            placeholder="https://example.com/mcp"
            className={inputClass}
          />
        </div>

        <div className="space-y-1.5">
          <label className={labelClass}>Authentication</label>
          <select
            value={form.authentication.type}
            onChange={e =>
              setForm({
                ...form,
                authentication: {
                  type: e.target.value as AuthType,
                  api_key: '',
                },
              })
            }
            className={inputClass}
          >
            <option value="none">No authentication</option>
            <option value="api_key">API key / Bearer token</option>
            <option value="oauth">OAuth 2.0 / 2.1</option>
          </select>
        </div>

        {form.authentication.type === 'api_key' && (
          <div className="space-y-1.5">
            <label className={labelClass}>API key</label>
            <input
              type="password"
              required
              autoComplete="new-password"
              value={form.authentication.api_key ?? ''}
              onChange={e =>
                setForm({
                  ...form,
                  authentication: {
                    ...form.authentication,
                    api_key: e.target.value,
                  },
                })
              }
              placeholder="Enter your API key"
              className={inputClass}
            />
            <p className="text-[11px] text-[var(--muted)]">
              Stored encrypted on the server.
            </p>
          </div>
        )}

        {form.authentication.type === 'oauth' && (
          <div className="flex items-start gap-2.5 rounded-lg border border-sky-500/25 bg-sky-500/10 p-3 text-xs text-sky-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
            <p>
              After clicking <strong>Add server</strong>, a sign-in window will
              open so you can authorize NOVA to access this MCP server.
            </p>
          </div>
        )}
      </div>

      <div className="my-5 flex gap-3 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3.5 text-xs">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
        <p>
          Only connect trusted MCP servers. They may execute tools and access
          data using your granted permissions.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-lg bg-red-50 p-3 text-xs text-red-600"
        >
          {error}
        </div>
      )}

      <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-4">
        <button
          type="button"
          disabled={submitting}
          onClick={onClose}
          className="h-9 rounded-lg border px-4 text-xs"
        >
          Cancel
        </button>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-[#101418] disabled:opacity-50"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Plus className="h-4 w-4" />
          )}
          {submitting
            ? form.authentication.type === 'oauth'
              ? 'Starting OAuth...'
              : 'Registering...'
            : 'Add server'}
        </button>
      </div>
    </form>
  )
}
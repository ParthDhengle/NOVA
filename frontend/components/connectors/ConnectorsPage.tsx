'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  AlertCircle,
  ChevronDown,
  ExternalLink,
  Loader2,
  MoreHorizontal,
  Plus,
  Plug,
  RefreshCw,
  Search,
  Server,
  Trash2,
  X,
} from 'lucide-react'

import {
  AddMCPServerModal,
  type CustomMCPConfig,
} from '@/components/connectors/AddMCPServerModal'
import { ApiError } from '@/lib/api/client'
import { connectorsApi } from '@/lib/api/connectors'
import type { Connector } from '@/lib/api/types'
import { openOAuthPopup } from '@/lib/utils'

type Modal = 'none' | 'custom' | 'detail'

const INITIAL_FORM: CustomMCPConfig = {
  name: '',
  description: '',
  connection: { type: 'url', url: '' },
  authentication: { type: 'none' },
}

function ErrorMessage({ children }: { children: string }) {
  return (
    <div
      role="alert"
      className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
    >
      {children}
    </div>
  )
}

function StatusBadge({ status }: { status: Connector['status'] }) {
  const styles: Record<string, { color: string; label: string }> = {
    connected: { color: 'text-emerald-600', label: 'Connected' },
    pending_auth: { color: 'text-amber-600', label: 'Authorizing...' },
    error: { color: 'text-red-600', label: 'Error' },
    disconnected: { color: 'text-zinc-500', label: 'Disconnected' },
  }

  const current = styles[status] ?? { color: 'text-zinc-500', label: status }

  return (
    <span className={`font-medium ${current.color}`}>
      ● {current.label}
    </span>
  )
}

export function ConnectorsPage() {
  const [items, setItems] = useState<Connector[]>([])
  const [selected, setSelected] = useState<Connector | null>(null)

  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  const [search, setSearch] = useState('')
  const [showAddMenu, setShowAddMenu] = useState(false)
  const [modal, setModal] = useState<Modal>('none')
  const [error, setError] = useState<string | null>(null)

  const [form, setForm] = useState<CustomMCPConfig>(INITIAL_FORM)
  const popupRef = useRef<Window | null>(null)

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase()

    return items.filter((item) =>
      `${item.name} ${item.description ?? ''}`
        .toLowerCase()
        .includes(query),
    )
  }, [items, search])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const data = await connectorsApi.list()
      setItems(data)

      setSelected((current) =>
        current
          ? data.find((item) => item.id === current.id) ?? null
          : null,
      )
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : 'Unable to load MCP servers.',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  // Listen for OAuth popup completion messages
  useEffect(() => {
    function handleOAuthMessage(event: MessageEvent) {
      if (event.data?.type === 'mcp_oauth_success') {
        popupRef.current?.close()
        popupRef.current = null
        setError(null)
        void load()
      } else if (event.data?.type === 'mcp_oauth_error') {
        popupRef.current?.close()
        popupRef.current = null
        setError(event.data.error || 'OAuth authorization failed.')
        void load()
      }
    }

    window.addEventListener('message', handleOAuthMessage)
    return () => window.removeEventListener('message', handleOAuthMessage)
  }, [load])

  function launchBlankOAuthPopup(): Window | null {
    popupRef.current?.close()
    const popup = openOAuthPopup()

    if (!popup) {
      setError(
        'Popup blocked by browser. Please allow popups for this site and click Connect again.',
      )
      return null
    }

    popupRef.current = popup
    return popup
  }

  function reopenOAuthPopup(authUrl: string) {
    const popup = launchBlankOAuthPopup()
    if (popup) {
      popup.location.href = authUrl
    }
  }

  function closeModal() {
    if (submitting || busyId) return

    setModal('none')
    setSelected(null)
    setError(null)
  }

  function openCustomForm() {
    setShowAddMenu(false)
    setForm(INITIAL_FORM)
    setError(null)
    setModal('custom')
  }

  function syncConnector(updated: Connector, preOpenedPopup?: Window | null) {
    setItems((current) => {
      const exists = current.some((item) => item.id === updated.id)

      return exists
        ? current.map((item) =>
            item.id === updated.id ? updated : item,
          )
        : [updated, ...current]
    })

    setSelected((current) =>
      current?.id === updated.id ? updated : current,
    )

    if (updated.authorization_url) {
      if (preOpenedPopup && !preOpenedPopup.closed) {
        preOpenedPopup.location.href = updated.authorization_url
      } else {
        reopenOAuthPopup(updated.authorization_url)
      }
    } else if (preOpenedPopup && !preOpenedPopup.closed) {
      preOpenedPopup.close()
      popupRef.current = null
    }
  }

  async function toggleConnection(connector: Connector) {
    setError(null)

    const isConnectingOAuth =
      connector.status !== 'connected' && connector.auth_type === 'oauth'

    // Open synchronously on user click BEFORE awaiting the API
    const popup = isConnectingOAuth ? launchBlankOAuthPopup() : null
    if (isConnectingOAuth && !popup) return

    setBusyId(connector.id)

    try {
      const updated =
        connector.status === 'connected'
          ? await connectorsApi.disconnect(connector.id)
          : await connectorsApi.connect(connector.id)

      syncConnector(updated, popup)
    } catch (cause) {
      popup?.close()
      popupRef.current = null
      setError(
        cause instanceof Error
          ? cause.message
          : 'Unable to update MCP connection.',
      )
    } finally {
      setBusyId(null)
    }
  }

  async function handleCreateCustom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (!form.name.trim()) {
      setError('Server name is required.')
      return
    }

    if (!form.connection.url.trim()) {
      setError('Server URL is required.')
      return
    }

    const isOAuth = form.authentication.type === 'oauth'

    // Open synchronously on user click BEFORE awaiting the API
    const popup = isOAuth ? launchBlankOAuthPopup() : null
    if (isOAuth && !popup) return

    setSubmitting(true)

    try {
      const payload: CustomMCPConfig = {
        name: form.name.trim(),
        description: form.description.trim(),
        connection: {
          type: 'url',
          url: form.connection.url.trim(),
        },
        authentication: {
          ...form.authentication,
        },
      }

      const created = await connectorsApi.create(payload)

      syncConnector(created, popup)
      setForm(INITIAL_FORM)
      setSelected(created)
      setModal('detail')
    } catch (cause) {
      popup?.close()
      popupRef.current = null
      setError(
        cause instanceof Error
          ? cause.message
          : 'Unable to register MCP server.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  async function removeConnector(connector: Connector) {
    if (!window.confirm(`Remove ${connector.name}?`)) return

    setError(null)
    setBusyId(connector.id)

    try {
      await connectorsApi.remove(connector.id)

      setItems((current) =>
        current.filter((item) => item.id !== connector.id),
      )

      setSelected(null)
      setModal('none')
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Unable to remove MCP server.',
      )
    } finally {
      setBusyId(null)
    }
  }

  function openDetails(connector: Connector) {
    setSelected(connector)
    setError(null)
    setModal('detail')
  }

  const connected = selected?.status === 'connected'

  return (
    <div className="relative mx-auto max-w-4xl px-4 py-6 text-zinc-900">
      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Integrations
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Connectors
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Connect external MCP servers to your AI agents.
          </p>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setShowAddMenu((value) => !value)}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-zinc-900 px-3.5 text-sm font-medium text-white hover:bg-zinc-800"
          >
            <Plus className="h-4 w-4" />
            Add connector
            <ChevronDown className="h-3.5 w-3.5" />
          </button>

          {showAddMenu && (
            <>
              <button
                type="button"
                aria-label="Close menu"
                className="fixed inset-0 z-10 cursor-default"
                onClick={() => setShowAddMenu(false)}
              />

              <div className="absolute right-0 top-full z-20 mt-2 w-64 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-lg">
                <button
                  type="button"
                  onClick={openCustomForm}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-zinc-50"
                >
                  <Server className="h-4 w-4" />
                  <span>
                    <strong className="block text-sm font-medium">
                      Custom MCP server
                    </strong>
                    <small className="text-xs text-zinc-500">
                      Connect using a server URL
                    </small>
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      {/* Errors */}
      {error && (
        <div className="mt-4 flex items-center gap-2">
          <div className="flex-1">
            <ErrorMessage>{error}</ErrorMessage>
          </div>

          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            className="rounded p-1.5 text-red-600 hover:bg-red-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Search */}
      <div className="my-6 flex gap-2.5">
        <div className="flex h-9 flex-1 items-center gap-2 rounded-lg border border-zinc-200 px-3 focus-within:border-zinc-400">
          <Search className="h-4 w-4 text-zinc-400" />

          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search MCP servers..."
            className="w-full bg-transparent text-sm outline-none placeholder:text-zinc-400"
          />

          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5 text-zinc-400" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          title="Refresh MCP servers"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-50 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
          />
        </button>
      </div>

      {/* Server list */}
      <section>
        <h2 className="mb-3 text-sm font-semibold text-zinc-700">
          Your MCP servers
        </h2>

        {loading ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-zinc-200 py-12 text-zinc-500">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span className="text-sm">Loading MCP servers...</span>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-zinc-200 py-12 text-center">
            <Plug className="h-6 w-6 text-zinc-400" />
            <strong className="text-sm font-medium">
              No MCP servers found
            </strong>
            <span className="text-xs text-zinc-500">
              {search
                ? 'Try another search.'
                : 'Add an MCP server to get started.'}
            </span>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 border-y border-zinc-200">
            {filteredItems.map((connector) => {
              const isConnected = connector.status === 'connected'
              const isBusy = busyId === connector.id

              return (
                <div
                  key={connector.id}
                  className="flex items-center justify-between gap-3 py-3.5"
                >
                  <button
                    type="button"
                    onClick={() => openDetails(connector)}
                    className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100">
                      <Server className="h-5 w-5 text-zinc-600" />
                    </div>

                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold">
                        {connector.name}
                      </div>

                      <div className="truncate text-xs text-zinc-500">
                        {connector.description || connector.server_url}
                      </div>

                      <div className="mt-1 flex items-center gap-2 text-xs">
                        <StatusBadge status={connector.status} />

                        <span className="text-zinc-300">·</span>

                        <span className="text-zinc-500">
                          {connector.tools.length} tools
                        </span>
                      </div>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void toggleConnection(connector)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs font-medium hover:bg-zinc-100 disabled:opacity-50"
                    >
                      {isBusy && (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      )}
                      {isConnected
                        ? 'Disconnect'
                        : connector.status === 'pending_auth'
                          ? 'Authorize'
                          : 'Connect'}
                    </button>

                    <button
                      type="button"
                      onClick={() => openDetails(connector)}
                      aria-label="View server details"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Modals */}
      {modal !== 'none' && (
        <div
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal()
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
        >
          {/* Server details */}
          {modal === 'detail' && selected && (
            <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl">
              <div className="mb-5 flex items-start justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    MCP server details
                  </p>

                  <h2 className="mt-1 text-xl font-semibold">
                    {selected.name}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p className="mb-4 text-sm text-zinc-600">
                {selected.description || 'No description provided.'}
              </p>

              {selected.last_error && (
                <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span className="break-words">{selected.last_error}</span>
                </div>
              )}

              {selected.status === 'pending_auth' && selected.authorization_url && (
                <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                  <span>Waiting for OAuth login in popup window.</span>
                  <button
                    type="button"
                    onClick={() => reopenOAuthPopup(selected.authorization_url!)}
                    className="inline-flex shrink-0 items-center gap-1 font-semibold underline hover:text-amber-950"
                  >
                    Reopen
                    <ExternalLink className="h-3 w-3" />
                  </button>
                </div>
              )}

              <div className="mb-4 rounded-lg bg-zinc-50 px-3.5 py-3">
                <p className="mb-1 text-xs font-medium text-zinc-500">
                  Server URL
                </p>
                <p className="break-all text-xs text-zinc-800">
                  {selected.server_url}
                </p>
              </div>

              <div className="mb-5 flex items-center justify-between rounded-lg bg-zinc-50 px-3.5 py-3 text-xs">
                <StatusBadge status={selected.status} />

                <span className="text-zinc-500">
                  {selected.tools.length} available tools
                </span>
              </div>

              <div className="mb-5">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Available tools
                </h3>

                {selected.tools.length ? (
                  <div className="flex flex-wrap gap-1.5">
                    {selected.tools.map((tool) => (
                      <code
                        key={tool}
                        className="rounded-md bg-zinc-100 px-2 py-1 font-mono text-xs"
                      >
                        {tool}
                      </code>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-zinc-400">
                    Connect the server to discover its tools.
                  </p>
                )}
              </div>

              <div className="mb-5">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Authentication
                </h3>

                <p className="text-xs uppercase text-zinc-600">
                  {selected.auth_type}
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-zinc-100 pt-4">
                <button
                  type="button"
                  disabled={busyId === selected.id}
                  onClick={() => void removeConnector(selected)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 text-xs font-medium text-red-600 hover:bg-red-100 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>

                <button
                  type="button"
                  disabled={busyId === selected.id}
                  onClick={() => void toggleConnection(selected)}
                  className="h-9 rounded-lg bg-zinc-900 px-4 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  {busyId === selected.id
                    ? 'Please wait...'
                    : connected
                      ? 'Disconnect'
                      : selected.status === 'pending_auth'
                        ? 'Authorize'
                        : 'Connect'}
                </button>
              </div>
            </div>
          )}

          {/* Add MCP server */}
          {modal === 'custom' && (
            <AddMCPServerModal
              form={form}
              setForm={setForm}
              error={error}
              submitting={submitting}
              onClose={closeModal}
              onSubmit={handleCreateCustom}
            />
          )}
        </div>
      )}
    </div>
  )
}
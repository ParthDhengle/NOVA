'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Blocks,
  Check,
  ChevronRight,
  FolderKanban,
  LogOut,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Settings2,
  Trash2,
  X,
} from 'lucide-react'
import { ApiError } from '@/lib/api/client'
import { chatApi } from '@/lib/api/chat'
import type { Chat, User } from '@/lib/api/types'
import type { Route } from '@/lib/types/route'
import { NovaLogo } from '@/components/ui/NovaLogo'

type Props = {
  route: Route
  navigate: (r: Route) => void
  activeChatId: string | null
  historyRefreshKey: number
  onSelectChat: (id: string) => void
  user: User | null
  onSignOut: () => void
  onNew: () => void
  onSearch: () => void
}

const NAV: [Route, string, React.ElementType][] = [
  ['projects', 'Projects', FolderKanban],
  ['connectors', 'Plugins', Blocks],
]

const GROUPS = ['Today', 'Yesterday', 'Previous 7 days', 'Earlier']

function groupFor(chat: Chat): string {
  const date = new Date(chat.updated_at)
  if (Number.isNaN(date.getTime())) return 'Earlier'
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const daysAgo = Math.floor((today.getTime() - day.getTime()) / 86_400_000)
  if (daysAgo <= 0) return 'Today'
  if (daysAgo === 1) return 'Yesterday'
  if (daysAgo < 7) return 'Previous 7 days'
  return 'Earlier'
}

export function Sidebar({
  route,
  navigate,
  activeChatId,
  historyRefreshKey,
  onSelectChat,
  user,
  onSignOut,
  onNew,
  onSearch,
}: Props) {
  const [chats, setChats] = useState<Chat[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [retryCount, setRetryCount] = useState(0)

  const [menuChatId, setMenuChatId] = useState<string | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const menuRef = useRef<HTMLDivElement>(null)

  const reload = useCallback(() => {
    setLoading(true)
    setError(null)
    chatApi
      .list()
      .then(setChats)
      .catch((cause: unknown) => {
        setError(
          cause instanceof ApiError
            ? cause.message
            : 'Unable to load chat history.',
        )
      })
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    reload()
  }, [reload, historyRefreshKey, retryCount])

  useEffect(() => {
    if (!menuChatId) return
    const handleOutsideClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuChatId(null)
      }
    }
    window.addEventListener('mousedown', handleOutsideClick)
    return () => window.removeEventListener('mousedown', handleOutsideClick)
  }, [menuChatId])

  const handleTogglePin = async (chat: Chat) => {
    const nextPinned = !chat.pinned
    setMenuChatId(null)
    setChats(prev =>
      prev.map(c => (c.id === chat.id ? { ...c, pinned: nextPinned } : c)),
    )
    try {
      const updated = await chatApi.update(chat.id, { pinned: nextPinned })
      setChats(prev => prev.map(c => (c.id === chat.id ? updated : c)))
    } catch (cause) {
      setChats(prev =>
        prev.map(c => (c.id === chat.id ? { ...c, pinned: chat.pinned } : c)),
      )
      setError(
        cause instanceof Error ? cause.message : 'Unable to update pin state.',
      )
    }
  }

  const startRename = (chat: Chat) => {
    setMenuChatId(null)
    setRenamingId(chat.id)
    setRenameValue(chat.title)
  }

  const commitRename = async (chat: Chat) => {
    const trimmed = renameValue.trim()
    setRenamingId(null)
    if (!trimmed || trimmed === chat.title) return

    setChats(prev =>
      prev.map(c => (c.id === chat.id ? { ...c, title: trimmed } : c)),
    )
    try {
      const updated = await chatApi.update(chat.id, { title: trimmed })
      setChats(prev => prev.map(c => (c.id === chat.id ? updated : c)))
    } catch (cause) {
      setChats(prev =>
        prev.map(c => (c.id === chat.id ? { ...c, title: chat.title } : c)),
      )
      setError(
        cause instanceof Error ? cause.message : 'Unable to rename chat.',
      )
    }
  }

  const handleDelete = async (chat: Chat) => {
    setMenuChatId(null)
    const snapshot = chats
    setChats(prev => prev.filter(c => c.id !== chat.id))
    if (String(activeChatId) === String(chat.id)) {
      onNew()
    }
    try {
      await chatApi.remove(chat.id)
    } catch (cause) {
      setChats(snapshot)
      setError(
        cause instanceof Error ? cause.message : 'Unable to delete chat.',
      )
    }
  }

  const pinnedChats = chats.filter(c => Boolean(c.pinned))
  const unpinnedChats = chats.filter(c => !c.pinned)

  const renderChatRow = (chat: Chat) => {
    const isActive = String(activeChatId) === String(chat.id)
    const isMenuOpen = menuChatId === chat.id
    const isRenaming = renamingId === chat.id

    if (isRenaming) {
      return (
        <div
          key={chat.id}
          className="flex items-center gap-1 rounded-md border border-[var(--accent)]/60 bg-[var(--panel2)] px-2 py-1"
        >
          <input
            autoFocus
            value={renameValue}
            onChange={e => setRenameValue(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') void commitRename(chat)
              if (e.key === 'Escape') setRenamingId(null)
            }}
            className="min-w-0 flex-1 bg-transparent text-xs text-[var(--foreground)] outline-none"
          />
          <button
            type="button"
            aria-label="Save title"
            onClick={() => void commitRename(chat)}
            className="rounded p-0.5 text-[var(--accent)] hover:bg-white/10"
          >
            <Check size={12} />
          </button>
          <button
            type="button"
            aria-label="Cancel rename"
            onClick={() => setRenamingId(null)}
            className="rounded p-0.5 text-[var(--muted)] hover:bg-white/10"
          >
            <X size={12} />
          </button>
        </div>
      )
    }

    return (
      <div
        key={chat.id}
        className={`group relative flex items-center rounded-md transition ${
          isActive
            ? 'bg-[var(--panel2)] font-medium text-[var(--accent)]'
            : 'text-[var(--foreground)]/80 hover:bg-[var(--panel2)] hover:text-[var(--foreground)]'
        }`}
      >
        <button
          type="button"
          onClick={() => onSelectChat(chat.id)}
          className="flex min-w-0 flex-1 items-center gap-1.5 py-1.5 pr-1 pl-2.5 text-left text-xs"
        >
          {chat.pinned && (
            <Pin size={11} className="shrink-0 text-[var(--accent)]" />
          )}
          <span className="truncate">{chat.title}</span>
        </button>

        {/* Quick Pin + More Menu Trigger */}
        <div className="flex shrink-0 items-center pr-1">
          <button
            type="button"
            title={chat.pinned ? 'Unpin chat' : 'Pin chat'}
            aria-label={chat.pinned ? 'Unpin chat' : 'Pin chat'}
            onClick={e => {
              e.stopPropagation()
              void handleTogglePin(chat)
            }}
            className={`rounded p-1 text-[var(--muted)] transition hover:bg-white/[0.08] hover:text-[var(--accent)] ${
              isMenuOpen
                ? 'opacity-100'
                : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
            }`}
          >
            {chat.pinned ? <PinOff size={12} /> : <Pin size={12} />}
          </button>

          <button
            type="button"
            aria-label="Chat options"
            onClick={e => {
              e.stopPropagation()
              setMenuChatId(isMenuOpen ? null : chat.id)
            }}
            className={`rounded p-1 text-[var(--muted)] transition hover:bg-white/[0.08] hover:text-[var(--foreground)] ${
              isMenuOpen
                ? 'opacity-100 text-[var(--foreground)]'
                : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
            }`}
          >
            <MoreHorizontal size={13} />
          </button>
        </div>

        {/* Context Dropdown */}
        {isMenuOpen && (
          <div
            ref={menuRef}
            className="absolute top-full right-1 z-30 mt-1 w-36 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--panel)] p-1 shadow-[0_12px_30px_rgba(0,0,0,0.45)]"
          >
            <button
              type="button"
              onClick={() => void handleTogglePin(chat)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-[var(--foreground)] transition hover:bg-[var(--panel2)]"
            >
              {chat.pinned ? (
                <>
                  <PinOff size={13} className="text-[var(--accent)]" />
                  <span>Unpin</span>
                </>
              ) : (
                <>
                  <Pin size={13} className="text-[var(--accent)]" />
                  <span>Pin chat</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => startRename(chat)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-[var(--foreground)] transition hover:bg-[var(--panel2)]"
            >
              <Pencil size={13} className="text-[var(--muted)]" />
              <span>Rename</span>
            </button>

            <div className="my-1 border-t border-[var(--border)]" />

            <button
              type="button"
              onClick={() => void handleDelete(chat)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-[var(--danger)] transition hover:bg-[var(--danger)]/10"
            >
              <Trash2 size={13} />
              <span>Delete</span>
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <aside className="hidden h-[100dvh] w-[256px] shrink-0 flex-col gap-3 overflow-hidden border-r border-[var(--border)] bg-[var(--sidebar)] px-3.5 pt-5 pb-3.5 sm:flex md:w-[256px]">
      {/* Brand */}
      <div className="flex items-center gap-2.5 px-2.5 pb-1.5 text-lg font-bold tracking-tight text-[var(--foreground)]">
        <NovaLogo />
        <span>NOVA</span>
      </div>

      {/* Primary New Chat CTA */}
      <button
        type="button"
        onClick={onNew}
        className="flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-3.5 text-xs font-bold text-[#071016] transition hover:brightness-110 active:scale-[0.99]"
      >
        <Plus size={15} strokeWidth={2.5} />
        <span>New chat</span>
      </button>

      {/* Scrollable Navigation & Chat History */}
      <div className="mt-1 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-0.5">
        <p className="mt-2 mb-1 px-2.5 text-[10px] font-bold tracking-[0.12em] text-[var(--muted)] uppercase">
          Workspace
        </p>

        {NAV.map(([id, label, Icon]) => {
          const active = route === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => navigate(id)}
              className={`flex h-8.5 w-full shrink-0 items-center gap-2.5 rounded-lg px-2.5 text-left text-xs font-medium transition ${
                active
                  ? 'bg-[var(--panel2)] text-[var(--accent)]'
                  : 'text-[var(--muted)] hover:bg-[var(--panel2)] hover:text-[var(--foreground)]'
              }`}
            >
              <Icon size={15} />
              <span>{label}</span>
            </button>
          )
        })}

        <button
          type="button"
          onClick={onSearch}
          className="mt-0.5 flex h-8.5 w-full shrink-0 items-center gap-2.5 rounded-lg border border-[var(--border)] px-2.5 text-left text-xs text-[var(--muted)] transition hover:bg-[var(--panel2)] hover:text-[var(--foreground)]"
        >
          <Search size={14} />
          <span className="flex-1">Search</span>
          <kbd className="rounded bg-[var(--panel2)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--muted)]">
            ⌘K
          </kbd>
        </button>

        <div className="mt-4 mb-1 px-2.5">
          <span className="text-[10px] font-bold tracking-[0.12em] text-[var(--muted)] uppercase">
            Chat history
          </span>
        </div>

        {loading && (
          <p className="px-2.5 py-2 text-xs text-[var(--muted)]">
            Loading history…
          </p>
        )}

        {error && (
          <div
            role="alert"
            className="flex flex-col gap-1.5 px-2.5 py-2 text-xs text-[var(--danger)]"
          >
            <span className="break-words">{error}</span>
            <button
              type="button"
              onClick={() => setRetryCount(count => count + 1)}
              className="w-fit rounded-md border border-[var(--border)] px-2 py-1 text-[11px] text-[var(--foreground)] hover:bg-[var(--panel2)]"
            >
              Retry
            </button>
          </div>
        )}

        {!loading && !error && chats.length === 0 && (
          <p className="px-2.5 py-2 text-xs text-[var(--muted)]">
            No conversations yet.
          </p>
        )}

        {/* Pinned Chats Section */}
        {!loading && !error && pinnedChats.length > 0 && (
          <div className="mt-1">
            <span className="mb-1 block px-2.5 text-[9px] font-bold tracking-[0.12em] text-[var(--accent)]/90 uppercase">
              Pinned
            </span>
            <div className="space-y-0.5">{pinnedChats.map(renderChatRow)}</div>
          </div>
        )}

        {/* Chronological Groups */}
        {!loading &&
          !error &&
          GROUPS.map(group => {
            const groupedChats = unpinnedChats.filter(
              chat => groupFor(chat) === group,
            )
            if (groupedChats.length === 0) return null
            return (
              <div key={group} className="mt-2">
                <span className="mb-1 block px-2.5 text-[9px] font-bold tracking-[0.12em] text-[var(--muted)]/80 uppercase">
                  {group}
                </span>
                <div className="space-y-0.5">
                  {groupedChats.map(renderChatRow)}
                </div>
              </div>
            )
          })}
      </div>

      {/* Bottom Profile & Settings Footer */}
      <div className="mt-auto flex shrink-0 flex-col gap-1 border-t border-[var(--border)] bg-[var(--sidebar)] pt-2.5">
        <button
          type="button"
          onClick={() => navigate('settings')}
          className={`flex h-8.5 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-xs transition ${
            route === 'settings'
              ? 'bg-[var(--panel2)] text-[var(--accent)]'
              : 'text-[var(--muted)] hover:bg-[var(--panel2)] hover:text-[var(--foreground)]'
          }`}
        >
          <Settings2 size={15} />
          <span>Settings</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('personalization')}
          className="flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left transition hover:bg-[var(--panel2)]"
        >
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#303b45] text-xs font-bold text-[#dff6ff]">
            {user?.username?.slice(0, 2).toUpperCase() ?? 'U'}
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <b className="truncate text-xs font-semibold text-[var(--foreground)]">
              {user?.username ?? user?.email}
            </b>
            <small className="truncate text-[11px] text-[var(--muted)]">
              {user?.email}
            </small>
          </span>
          <ChevronRight size={14} className="shrink-0 text-[var(--muted)]" />
        </button>

        <button
          type="button"
          onClick={onSignOut}
          className="flex h-8.5 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-xs text-[var(--muted)] transition hover:bg-[var(--panel2)] hover:text-[var(--danger)]"
        >
          <LogOut size={15} />
          <span>Sign out</span>
        </button>
      </div>
    </aside>
  )
}
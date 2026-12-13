'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Sidebar } from '@/components/layout/Sidebar'
import { Topbar } from '@/components/layout/Topbar'
import { SearchPalette } from '@/components/layout/SearchPalette'
import { AuthGate, useAuth } from '@/components/auth/AuthProvider'
import type { Route } from '@/lib/types/route'

type Props = {
  children: ReactNode
  activeChatId?: string | null
  historyRefreshKey?: number
}

function routeFromPathname(pathname: string): Route {
  if (pathname.startsWith('/projects')) return 'projects'
  if (pathname.startsWith('/connectors')) return 'connectors'
  if (pathname.startsWith('/personalization')) return 'personalization'
  if (pathname.startsWith('/settings')) return 'settings'
  return 'chat'
}

export function WorkspaceShell({
  children,
  activeChatId = null,
  historyRefreshKey = 0,
}: Props) {
  const auth = useAuth()
  const router = useRouter()
  const pathname = usePathname()
  const [palette, setPalette] = useState(false)

  const route = routeFromPathname(pathname)

  const navigate = useCallback(
    (target: Route) => {
      router.push(target === 'chat' ? '/chat' : `/${target}`)
    },
    [router],
  )

  const startNewChat = useCallback(
    (projectId?: string) => {
      if (projectId) {
        router.push(`/chat?project=${encodeURIComponent(projectId)}`)
      } else {
        router.push('/chat')
      }
    },
    [router],
  )

  const selectChat = useCallback(
    (id: string) => {
      router.push(`/chat/${encodeURIComponent(id)}`)
    },
    [router],
  )

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette(true)
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault()
        startNewChat()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [startNewChat])

  return (
    <AuthGate>
      <main className="flex h-[100dvh] w-full overflow-hidden bg-[var(--background)] text-[var(--foreground)]">
        <Sidebar
          route={route}
          navigate={navigate}
          activeChatId={activeChatId}
          historyRefreshKey={historyRefreshKey}
          onSelectChat={selectChat}
          user={auth.user}
          onSignOut={() => void auth.logout()}
          onNew={() => startNewChat()}
          onSearch={() => setPalette(true)}
        />

        <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <Topbar route={route} />

          <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
        </section>

        {palette && (
          <SearchPalette
            close={() => setPalette(false)}
            navigate={navigate}
            onSelectChat={selectChat}
            onNewChat={() => startNewChat()}
          />
        )}
      </main>
    </AuthGate>
  )
}
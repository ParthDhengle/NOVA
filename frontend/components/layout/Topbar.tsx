'use client'

import { useState } from 'react'
import { ChevronRight, ShieldCheck } from 'lucide-react'
import { FeatureUnavailable } from '@/components/ui/FeatureUnavailable'
import type { Route } from '@/lib/types/route'

type Props = {
  route: Route
}

export function Topbar({ route }: Props) {
  const [showUnavailable, setShowUnavailable] = useState(false)

  const title =
    route === 'chat' ? 'Chat' : route[0].toUpperCase() + route.slice(1)

  return (
    <>
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--background)] px-5 sm:px-7">
        <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
          <span>Workspace</span>
          <ChevronRight size={14} />
          <b className="font-semibold text-[var(--foreground)]">{title}</b>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowUnavailable(true)}
            className="hidden h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-transparent px-3 text-xs text-[var(--foreground)] transition hover:border-[var(--accent)] hover:text-[var(--accent)] sm:flex"
          >
            <ShieldCheck size={14} />
            <span>Share</span>
          </button>
        </div>
      </header>

      <FeatureUnavailable
        open={showUnavailable}
        feature="Sharing"
        onClose={() => setShowUnavailable(false)}
      />
    </>
  )
}
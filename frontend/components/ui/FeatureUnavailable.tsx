'use client'

import { Info, X } from 'lucide-react'

type Props = {
  open: boolean
  onClose: () => void
  feature?: string
}

export function FeatureUnavailable({
  open,
  onClose,
  feature = 'This feature',
}: Props) {
  if (!open) return null

  return (
    <div
      role="status"
      className="fixed bottom-7 left-1/2 z-50 flex min-w-[320px] max-w-[420px] -translate-x-1/2 animate-[fadeIn_0.2s_ease-out] items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3.5 py-3 shadow-[0_10px_35px_rgba(0,0,0,0.45)]"
    >
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.08] text-[var(--accent)]">
        <Info size={18} />
      </div>

      <div className="flex flex-1 flex-col gap-0.5">
        <strong className="text-xs font-semibold text-[var(--foreground)]">
          Not available yet
        </strong>
        <span className="text-xs text-[var(--muted)]">
          {feature} is still being worked on.
        </span>
      </div>

      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="flex items-center justify-center p-1 text-[var(--muted)] transition hover:text-[var(--foreground)]"
      >
        <X size={16} />
      </button>
    </div>
  )
}
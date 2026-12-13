'use client'

import type { ReactNode } from 'react'

export function IconButton({
  label,
  children,
  onClick,
}: {
  label: string
  children: ReactNode
  onClick?: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid h-8 w-8 place-items-center rounded-lg bg-transparent text-[var(--muted)] transition hover:bg-[var(--panel2)] hover:text-[var(--foreground)]"
    >
      {children}
    </button>
  )
}


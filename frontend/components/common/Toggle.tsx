'use client'

interface ToggleProps {
  checked: boolean
  onChange: (checked: boolean) => void
  label?: string
  disabled?: boolean
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled = false,
}: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      data-state={checked ? 'on' : 'off'}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full p-[3px] transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-45 ${
        checked ? 'bg-[var(--accent)]' : 'bg-[#303840]'
      }`}
    >
      <span
        className={`block h-4 w-4 rounded-full transition-transform duration-200 ${
          checked
            ? 'translate-x-4 bg-[#071016]'
            : 'translate-x-0 bg-[var(--muted)]'
        }`}
      />
    </button>
  )
}
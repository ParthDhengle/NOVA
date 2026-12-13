import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}


export function openOAuthPopup(): Window | null {
  const width = 540
  const height = 680
  const left = window.screenX + (window.outerWidth - width) / 2
  const top = window.screenY + (window.outerHeight - height) / 2

  const popup = window.open(
    'about:blank',
    'nova_mcp_oauth',
    `width=${width},height=${height},left=${left},top=${top},popup=yes,resizable=yes,scrollbars=yes`,
  )

  if (popup) {
    popup.document.write(
      '<body style="background:#0b0f14;color:#e2e8f0;font-family:system-ui,sans-serif;display:grid;place-items:center;height:100vh;margin:0"><p>Redirecting to authorization…</p></body>',
    )
  }

  return popup
}
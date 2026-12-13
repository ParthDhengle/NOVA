'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Eye, PenLine, Square } from 'lucide-react'

import { ChatMarkdown } from './ChatMarkdown'
import type { ChatMode } from '@/lib/api/types'

type Props = {
  onSend: (message: string) => void
  onStop: () => void
  streaming: boolean
  disabled?: boolean
  mode: ChatMode
  onModeChange: (mode: ChatMode) => void
  placeholder?: string
}

const MAX_TEXTAREA_HEIGHT = 200

export function ChatComposer({
  onSend,
  onStop,
  streaming,
  disabled = false,
  mode,
  onModeChange,
  placeholder = 'Message NOVA...',
}: Props) {
  const [input, setInput] = useState('')
  const [preview, setPreview] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const canSend = input.trim().length > 0 && !streaming && !disabled

  // Auto-resize textarea smoothly up to 200px
  useEffect(() => {
    const el = textareaRef.current
    if (!el || preview) return

    el.style.height = 'auto'
    const nextHeight = Math.min(el.scrollHeight, MAX_TEXTAREA_HEIGHT)
    el.style.height = `${Math.max(nextHeight, 44)}px`
    el.style.overflowY = el.scrollHeight > MAX_TEXTAREA_HEIGHT ? 'auto' : 'hidden'
  }, [input, preview])

  const submit = () => {
    const message = input.trim()
    if (!message || !canSend) return

    onSend(message)
    setInput('')
    setPreview(false)

    if (textareaRef.current) {
      textareaRef.current.style.height = '44px'
      textareaRef.current.style.overflowY = 'hidden'
    }
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-3 pt-2 sm:px-6">
      <div
        className="
          relative overflow-hidden rounded-2xl
          border border-white/[0.11] bg-[#131920]/95
          shadow-[0_10px_40px_rgba(0,0,0,0.45)]
          backdrop-blur-md transition-colors duration-200
          focus-within:border-sky-400/40 focus-within:bg-[#151c24]
        "
      >
        {/* Input / Markdown Preview Area */}
        <div className="px-4 pt-3.5 pb-2">
          {preview ? (
            <div className="max-h-[200px] min-h-[44px] overflow-y-auto pr-1">
              {input.trim() ? (
                <ChatMarkdown content={input} />
              ) : (
                <p className="py-2 text-sm text-gray-500">Nothing to preview.</p>
              )}
            </div>
          ) : (
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              disabled={disabled}
              placeholder={placeholder}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => {
                if (
                  e.key === 'Enter' &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault()
                  submit()
                }
              }}
              className="
                block max-h-[200px] min-h-[44px] w-full resize-none
                bg-transparent text-[14.5px] leading-6 text-gray-100
                outline-none placeholder:text-gray-500
                disabled:opacity-50
              "
            />
          )}
        </div>

        {/* Bottom Action Toolbar */}
        <div className="flex items-center justify-between border-t border-white/[0.05] px-3 py-2">
          <div className="flex items-center gap-1.5">
            {/* Mode Switcher */}
            <div className="flex items-center rounded-lg border border-white/[0.07] bg-black/25 p-0.5">
              {(['Chat', 'Research'] as const).map(item => (
                <button
                  key={item}
                  type="button"
                  disabled={streaming}
                  onClick={() => onModeChange(item)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                    mode === item
                      ? 'bg-sky-400/15 text-sky-300 shadow-sm'
                      : 'text-gray-500 hover:text-gray-300'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>

            {/* Markdown Preview Toggle */}
            <button
              type="button"
              title={preview ? 'Back to editor' : 'Preview Markdown'}
              onClick={() => setPreview(v => !v)}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition ${
                preview
                  ? 'bg-sky-400/15 text-sky-300'
                  : 'text-gray-500 hover:bg-white/[0.05] hover:text-gray-300'
              }`}
            >
              {preview ? <PenLine size={13} /> : <Eye size={13} />}
              <span className="hidden sm:inline">
                {preview ? 'Edit' : 'Preview'}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden text-[11px] text-gray-500 md:inline">
              <kbd className="rounded bg-white/[0.06] px-1.5 py-0.5 font-sans text-[10px] text-gray-400">
                Shift + Enter
              </kbd>{' '}
              for new line
            </span>

            <button
              type="button"
              disabled={!streaming && !canSend}
              onClick={() => (streaming ? onStop() : submit())}
              aria-label={streaming ? 'Stop generation' : 'Send message'}
              className={`
                flex h-8 w-8 items-center justify-center rounded-xl
                transition-all duration-150 active:scale-95
                ${
                  streaming
                    ? 'bg-red-500/20 text-red-400 ring-1 ring-red-500/30 hover:bg-red-500/30'
                    : canSend
                      ? 'bg-sky-400 text-[#07111a] shadow-[0_0_20px_rgba(56,189,248,0.35)] hover:bg-sky-300'
                      : 'cursor-not-allowed bg-white/[0.06] text-gray-600'
                }
              `}
            >
              {streaming ? (
                <Square size={13} className="fill-current" />
              ) : (
                <ArrowUp size={16} strokeWidth={2.5} />
              )}
            </button>
          </div>
        </div>
      </div>

      <p className="mt-1.5 text-center text-[10px] text-gray-600">
        NOVA can make mistakes. Verify important information.
      </p>
    </div>
  )
}
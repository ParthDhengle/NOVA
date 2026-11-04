
'use client'

import { useRef, useState } from 'react'
import {
  ArrowUp,
  Eye,
  Loader2,
  Paperclip,
  Pause,
  PenLine,
} from 'lucide-react'

import { ChatMarkdown } from './ChatMarkdown'

type Props = {
  onSend: (message: string) => void
  onStop: () => void
  streaming: boolean
  disabled?: boolean
  placeholder?: string
}

export function ChatComposer({
  onSend,
  onStop,
  streaming,
  disabled = false,
  placeholder = 'Message NOVA...',
}: Props) {
  const [input, setInput] = useState('')
  const [preview, setPreview] = useState(false)

  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const canSend = !!input.trim() && !streaming && !disabled

  const updateInput = (value: string) => {
    setInput(value)

    requestAnimationFrame(() => {
      const element = textareaRef.current
      if (!element) return

      element.style.height = 'auto'
      element.style.height = `${Math.min(element.scrollHeight, 220)}px`
    })
  }

  const submit = () => {
    const message = input.trim()

    if (!message || !canSend) return

    onSend(message)
    setInput('')
    setPreview(false)

    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
    }
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-4 sm:px-8">
      <div className="
        overflow-hidden rounded-2xl
        border border-white/[0.11]
        bg-[#151b22]
        shadow-[0_12px_45px_rgba(0,0,0,0.22)]
        transition
        focus-within:border-sky-400/30
      ">
        {/* Input / Markdown Preview */}
        <div className="min-h-[65px] px-5 pt-4">
          {preview ? (
            <div className="min-h-[65px] max-h-[220px] overflow-y-auto py-2">
              {input.trim() ? (
                <ChatMarkdown content={input} />
              ) : (
                <p className="text-sm text-gray-600">
                  Nothing to preview.
                </p>
              )}
            </div>
          ) : (
            <textarea
              ref={textareaRef}
              rows={2}
              value={input}
              disabled={disabled}
              placeholder={placeholder}
              onChange={e => updateInput(e.target.value)}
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
                max-h-[220px] min-h-[65px] w-full
                resize-none bg-transparent
                text-sm leading-7 text-gray-100
                outline-none
                placeholder:text-gray-600
                disabled:opacity-50
              "
            />
          )}
        </div>

        {/* Composer Toolbar */}
        <div className="flex items-center justify-between px-3 pb-3">
          <div className="flex items-center gap-1">
            <button
              type="button"
              title={preview ? 'Edit Markdown' : 'Preview Markdown'}
              onClick={() => setPreview(v => !v)}
              className={`
                flex items-center gap-1.5 rounded-lg px-2.5 py-2
                text-xs transition
                ${preview
                  ? 'bg-sky-400/10 text-sky-300'
                  : 'text-gray-500 hover:bg-white/[0.06] hover:text-gray-300'
                }
              `}
            >
              {preview ? <PenLine size={14} /> : <Eye size={14} />}
              {preview ? 'Edit' : 'Preview'}
            </button>

            <span className="hidden text-[10px] text-gray-600 sm:inline">
              Markdown supported
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden text-[10px] text-gray-600 sm:inline">
              Shift + Enter for new line
            </span>

            <button
              type="button"
              disabled={!streaming && !canSend}
              onClick={streaming ? onStop : submit}
              aria-label={streaming ? 'Stop generation' : 'Send message'}
              className={`
                flex h-9 w-9 items-center justify-center rounded-xl
                transition
                ${streaming
                  ? 'bg-red-500/15 text-red-400 hover:bg-red-500/25'
                  : canSend
                    ? 'bg-sky-400 text-[#07111a] hover:bg-sky-300'
                    : 'cursor-not-allowed bg-white/[0.06] text-gray-600'
                }
              `}
            >
              {streaming
                ? <Pause size={16} />
                : <ArrowUp size={17} />
              }
            </button>
          </div>
        </div>
      </div>

      <p className="mt-2 text-center text-[10px] text-gray-600">
        NOVA can make mistakes. Verify important information.
      </p>
    </div>
  )
}

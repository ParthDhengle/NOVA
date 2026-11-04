
'use client'

import { useState } from 'react'
import { AlertCircle, Sparkles } from 'lucide-react'

import { useChat } from './useChat'
import { ChatMessages } from './ChatMessages'
import { ChatComposer } from './ChatComposer'

type Props = {
  initialChatId?: string | null
  onChatChanged?: () => void
  projectId?: string | null
    userName?: string
  agentId?: string
  modelId?: string
  mode?: 'Chat' | 'Research'
  toolIds?: string[]
  connectorIds?: string[]
  fileIds?: string[]
}

export function Chat({
  initialChatId = null,
  onChatChanged,
  projectId,
  agentId = '',
  modelId = '',
  mode = 'Chat',
  toolIds = [],
  connectorIds = [],
  fileIds = [],
}: Props) {
  const [currentMode, setCurrentMode] = useState(mode)

  const session = useChat({
    initialChatId,
    onChatChanged,
  })

  const send = (message: string) => {
    void session.send(message, {
      mode: currentMode,
      agent_id: agentId || undefined,
      model_id: modelId || undefined,
      project_id: projectId || undefined,
      tool_ids: toolIds,
      connector_ids: connectorIds,
      file_ids: fileIds,
    })
  }

  return (
    <div className="
      flex h-full min-h-0 flex-col overflow-hidden
      bg-[#0b1016] text-gray-100
    ">
      {/* Header */}
      <header className="
        flex shrink-0 items-center justify-between
        border-b border-white/[0.06]
        px-5 py-3 sm:px-8
      ">
        <div className="flex items-center gap-3">
          <div className="
            flex h-9 w-9 items-center justify-center
            rounded-xl border border-sky-400/20
            bg-sky-400/[0.08]
          ">
            <Sparkles size={17} className="text-sky-400" />
          </div>

          <div>
            <h1 className="text-sm font-semibold tracking-wide">
              NOVA
            </h1>

            <p className="text-[10px] text-gray-500">
              {currentMode === 'Research'
                ? 'Research workspace'
                : 'AI assistant'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className={`
            h-1.5 w-1.5 rounded-full
            ${session.streaming
              ? 'animate-pulse bg-emerald-400'
              : 'bg-gray-600'
            }
          `} />

          <span className="text-[11px] text-gray-500">
            {session.streaming ? 'Working' : 'Ready'}
          </span>
        </div>
      </header>

      {/* Error */}
      {session.error && (
        <div className="
          mx-auto mt-3 flex w-[calc(100%-2rem)]
          max-w-4xl items-center gap-2
          rounded-lg border border-red-400/20
          bg-red-400/[0.06] px-3 py-2.5
          text-xs text-red-300
        ">
          <AlertCircle size={14} className="shrink-0" />

          <span className="flex-1 break-words">
            {session.error}
          </span>

          <button
            onClick={() => session.setError(null)}
            className="text-red-300/70 hover:text-red-200"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Messages */}
      <main className="min-h-0 flex-1 overflow-y-auto">
        <ChatMessages
          messages={session.messages}
          loading={session.loading}
        />
      </main>

      {/* Composer */}
      <footer className="
        shrink-0 border-t border-white/[0.05]
        bg-[#0b1016]/95 pt-3
      ">
        <ChatComposer
          streaming={session.streaming}
          disabled={session.loading}
          onSend={send}
          onStop={() => void session.stop()}
          placeholder={
            currentMode === 'Research'
              ? 'Ask NOVA to research something...'
              : 'Message NOVA...'
          }
        />

        {/* Optional mode selector */}
        <div className="
          mx-auto flex max-w-4xl justify-center
          gap-2 px-4 pb-2
        ">
          {(['Chat', 'Research'] as const).map(item => (
            <button
              key={item}
              disabled={session.streaming}
              onClick={() => setCurrentMode(item)}
              className={`
                rounded-md px-3 py-1 text-[10px] transition
                ${currentMode === item
                  ? 'bg-sky-400/10 text-sky-300'
                  : 'text-gray-600 hover:text-gray-300'
                }
              `}
            >
              {item}
            </button>
          ))}
        </div>
      </footer>
    </div>
  )
}

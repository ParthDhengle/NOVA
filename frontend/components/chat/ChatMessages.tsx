'use client'

import { useEffect, useRef, useState } from 'react'
import {
  Activity,
  Bot,
  Check,
  ChevronDown,
  Circle,
  Copy,
  Loader2,
  ShieldAlert,
  Wrench,
  X,
  Zap,
} from 'lucide-react'

import { ChatMarkdown } from './ChatMarkdown'
import type { AgentEvent, Approval, ChatMessage } from '@/lib/api/types'

type Props = {
  messages: ChatMessage[]
  loading?: boolean
  pendingApproval?: Approval | null
  submittingApproval?: boolean
  onApproveTool?: (approved: boolean) => void
}

function getLabel(event: AgentEvent): string {
  switch (event.type) {
    case 'chat_init':
      return 'Chat initialized'
    case 'run_start':
      return 'Processing request'
    case 'execution_mode':
      return `Mode: ${event.mode}`
    case 'response_started':
      return 'Writing response'
    case 'response_completed':
      return 'Response ready'
    case 'supervisor_started':
      return 'Planning tool execution'
    case 'supervisor_completed':
      return 'Execution finished'
    case 'agent_start':
      return `${event.agent} started`
    case 'agent_end':
      return `${event.agent} finished`
    case 'agent_token':
      return `${event.agent_id ?? event.agent ?? 'Agent'} working`
    case 'agent_node_completed':
      return `${event.agent_id}: ${event.node}`
    case 'agent_custom_event':
      return `${event.agent_id}: activity`
    case 'tool_start':
      return `Running ${event.tool}`
    case 'tool_end':
      return `Completed ${event.tool}`
    case 'message_delta':
      return 'Streaming'
    case 'node_completed':
      return `Step: ${event.node}`
    case 'human_approval_required':
      return 'Waiting for your confirmation'
    case 'run_cancelled':
      return 'Stopped by user'
    case 'error':
      return 'Execution error'
    case 'run_complete':
      return 'Done'
  }
}

function getIcon(event: AgentEvent) {
  if (event.type.startsWith('tool_')) return <Wrench size={12} />
  if (event.type.startsWith('agent_')) return <Bot size={12} />
  if (event.type === 'human_approval_required') return <ShieldAlert size={12} />
  if (
    event.type === 'execution_mode' ||
    event.type === 'supervisor_started' ||
    event.type === 'supervisor_completed'
  ) {
    return <Zap size={12} />
  }
  if (event.type === 'run_complete' || event.type === 'response_completed') {
    return <Check size={12} />
  }
  return <Circle size={10} />
}

function ActivityTimeline({
  events,
  live,
}: {
  events: AgentEvent[]
  live: boolean
}) {
  const [open, setOpen] = useState(live)

  useEffect(() => {
    setOpen(live)
  }, [live])

  // Filter noisy internal node transitions unless debugging
  const visibleEvents = events.filter(
    e =>
      e.type !== 'chat_init' &&
      e.type !== 'response_started' &&
      e.type !== 'response_completed',
  )

  if (!visibleEvents.length) return null

  return (
    <div className="mb-3 overflow-hidden rounded-xl border border-white/[0.07] bg-[#11161d]">
      <button
        type="button"
        onClick={() => setOpen(value => !value)}
        className="flex w-full items-center justify-between px-3 py-2 text-left transition hover:bg-white/[0.02]"
      >
        <span className="flex items-center gap-2 text-xs text-gray-300">
          <Activity size={13} className="text-sky-400" />
          <span className="font-medium">Activity</span>
          <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] text-gray-400">
            {visibleEvents.length}
          </span>

          {live && (
            <span className="flex items-center gap-1.5 text-[11px] text-emerald-400">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              Live
            </span>
          )}
        </span>

        <ChevronDown
          size={14}
          className={`text-gray-500 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="space-y-1 border-t border-white/[0.06] px-3 py-2">
          {visibleEvents.map((event, index) => {
            const isLast = index === visibleEvents.length - 1
            const running =
              live &&
              isLast &&
              (event.type === 'run_start' ||
                event.type === 'supervisor_started' ||
                event.type === 'agent_start' ||
                event.type === 'tool_start')
            const failed = event.type === 'error'

            return (
              <div
                key={`${event.type}-${index}`}
                className="flex items-center gap-2.5 py-1 text-xs"
              >
                <div
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${
                    failed
                      ? 'bg-red-400/10 text-red-400'
                      : running
                        ? 'bg-sky-400/10 text-sky-400'
                        : 'bg-emerald-400/10 text-emerald-400'
                  }`}
                >
                  {running ? (
                    <Loader2 size={11} className="animate-spin" />
                  ) : (
                    getIcon(event)
                  )}
                </div>

                <span className="flex-1 truncate text-gray-300">
                  {getLabel(event)}
                </span>

                <span className="text-[10px] text-gray-500">
                  {running ? 'Running' : failed ? 'Failed' : 'Done'}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function CopyMessageButton({ content }: { content: string }) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    await navigator.clipboard.writeText(content)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      title="Copy full response"
      className="mt-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] text-gray-500 transition hover:bg-white/[0.05] hover:text-gray-300"
    >
      {copied ? (
        <>
          <Check size={12} className="text-emerald-400" />
          <span className="text-emerald-400">Copied response</span>
        </>
      ) : (
        <>
          <Copy size={12} />
          <span>Copy</span>
        </>
      )}
    </button>
  )
}

function ApprovalPromptCard({
  approval,
  submitting,
  onDecision,
}: {
  approval: Approval & { arguments?: Record<string, unknown> }
  submitting: boolean
  onDecision: (approved: boolean) => void
}) {
  return (
    <div className="my-4 overflow-hidden rounded-xl border border-amber-400/30 bg-amber-500/[0.06] p-4 shadow-lg">
      <div className="flex items-start gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300">
          <ShieldAlert size={17} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
            Action Confirmation Required
          </p>
          <h4 className="mt-0.5 text-sm font-semibold text-white">
            {approval.title}
          </h4>
          <p className="mt-1 text-xs leading-5 text-gray-300">
            {approval.description}
          </p>

          {approval.arguments && Object.keys(approval.arguments).length > 0 && (
            <pre className="mt-2.5 overflow-x-auto rounded-lg border border-white/[0.08] bg-[#0b1016] p-2.5 text-[11px] text-sky-200">
              {JSON.stringify(approval.arguments, null, 2)}
            </pre>
          )}

          <div className="mt-3.5 flex items-center gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => onDecision(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-[#06130c] transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Check size={13} strokeWidth={2.5} />
              )}
              Approve & Execute
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() => onDecision(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-gray-300 transition hover:bg-white/[0.08] disabled:opacity-50"
            >
              <X size={13} />
              Reject
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function ChatMessages({
  messages,
  loading,
  pendingApproval,
  submittingApproval = false,
  onApproveTool,
}: Props) {
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'end',
    })
  }, [messages, pendingApproval])

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
      {loading && (
        <div className="flex flex-col items-center justify-center py-16 text-sm text-gray-400">
          <Loader2 className="mb-2.5 animate-spin text-sky-400" size={20} />
          Loading conversation...
        </div>
      )}

      {!loading && messages.length === 0 && (
        <div className="flex min-h-[52vh] flex-col items-center justify-center text-center">
          <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-sky-400/25 bg-sky-400/[0.08] shadow-[0_0_30px_rgba(56,189,248,0.12)]">
            <Bot size={26} className="text-sky-400" />
          </div>

          <h2 className="text-xl font-semibold tracking-tight text-gray-100">
            How can I help you today?
          </h2>

          <p className="mt-2 max-w-md text-sm leading-6 text-gray-400">
            Write code, research topics, or execute actions across your connected MCP tools.
          </p>
        </div>
      )}

      <div className="space-y-7">
        {messages.map((message, idx) => {
          const isLastAssistant =
            message.role === 'assistant' && idx === messages.length - 1

          return (
            <article
              key={message.id}
              className="w-full animate-[fadeIn_0.2s_ease-out]"
            >
              {message.role === 'user' ? (
                <div className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-sm border border-white/[0.08] bg-[#1a222d] px-4 py-3 text-[14.5px] leading-6 text-gray-100 shadow-sm sm:max-w-[75%]">
                    <p className="whitespace-pre-wrap break-words">
                      {message.content}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex gap-3.5">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-sky-400/25 bg-sky-400/[0.08]">
                    <Bot size={16} className="text-sky-400" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="mb-1.5 flex items-center gap-2">
                      <span className="text-xs font-semibold tracking-wide text-gray-200">
                        NOVA
                      </span>

                      {message.streaming && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-400/10 px-2 py-0.5 text-[10px] font-medium text-sky-400">
                          <span className="h-1 w-1 animate-ping rounded-full bg-sky-400" />
                          Streaming
                        </span>
                      )}
                    </div>

                    <ActivityTimeline
                      events={message.events}
                      live={message.streaming ?? false}
                    />

                    {/* HITL Approval Card if paused on this turn */}
                    {isLastAssistant && pendingApproval && onApproveTool && (
                      <ApprovalPromptCard
                        approval={pendingApproval}
                        submitting={submittingApproval}
                        onDecision={onApproveTool}
                      />
                    )}

                    {message.content ? (
                      <div>
                        <ChatMarkdown content={message.content} />
                        {message.streaming && (
                          <span className="ml-1 inline-block h-4 w-1.5 animate-pulse rounded-sm bg-sky-400 align-middle" />
                        )}
                        {!message.streaming && (
                          <CopyMessageButton content={message.content} />
                        )}
                      </div>
                    ) : message.streaming && !pendingApproval ? (
                      <div className="flex items-center gap-2 py-2 text-xs text-gray-400">
                        <Loader2 size={13} className="animate-spin text-sky-400" />
                        <span>Thinking...</span>
                      </div>
                    ) : null}
                  </div>
                </div>
              )}
            </article>
          )
        })}
      </div>

      <div ref={bottomRef} className="h-4" />
    </div>
  )
}
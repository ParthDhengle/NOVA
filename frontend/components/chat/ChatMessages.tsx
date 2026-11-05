'use client'

import { useEffect, useRef, useState } from 'react'

import {
  Activity,
  Bot,
  Check,
  ChevronDown,
  Circle,
  Loader2,
  Wrench,
  Zap,
} from 'lucide-react'

import { ChatMarkdown } from './ChatMarkdown'
import type { AgentEvent, ChatMessage } from '@/lib/api/types'

type Props = {
  messages: ChatMessage[]
  loading?: boolean
}

function getLabel(event: AgentEvent): string {
  switch (event.type) {
    case 'run_start':
      return 'Execution started'

    case 'execution_mode':
      return `Mode: ${event.mode}`

    case 'response_started':
      return 'Generating final response'

    case 'response_completed':
      return 'Final response generated'

    case 'supervisor_started':
      return 'Supervisor started'

    case 'supervisor_completed':
      return 'Supervisor completed'

    case 'agent_start':
      return `${event.agent} started`

    case 'agent_end':
      return `${event.agent} completed`

    case 'agent_token':
      return `${event.agent_id ?? event.agent ?? 'Agent'} responding`

    case 'agent_node_completed':
      return `${event.agent_id}: ${event.node} completed`

    case 'agent_custom_event':
      return `${event.agent_id}: Agent activity`

    case 'tool_start':
      return `Using ${event.tool}`

    case 'tool_end':
      return `${event.tool} completed`

    case 'message_delta':
      return 'Generating response'

    case 'node_completed':
      return `Node completed: ${event.node}`

    case 'human_approval_required':
      return 'Approval required'

    case 'run_cancelled':
      return 'Execution cancelled'

    case 'error':
      return 'Execution failed'

    case 'run_complete':
      return 'Execution completed'
  }
}

function getIcon(event: AgentEvent) {
  if (event.type.startsWith('tool_')) {
    return <Wrench size={13} />
  }

  if (event.type.startsWith('agent_')) {
    return <Bot size={13} />
  }

  if (
    event.type === 'execution_mode' ||
    event.type === 'supervisor_started' ||
    event.type === 'supervisor_completed'
  ) {
    return <Zap size={13} />
  }

  if (
    event.type === 'run_complete' ||
    event.type === 'response_completed'
  ) {
    return <Check size={13} />
  }

  return <Circle size={11} />
}

function ActivityTimeline({
  events,
  live,
}: {
  events: AgentEvent[]
  live: boolean
}) {
  const [open, setOpen] = useState(true)

  if (!events.length) return null

  return (
    <div className="
      mb-5 overflow-hidden rounded-xl
      border border-white/[0.07]
      bg-[#11161c]
    ">
      <button
        type="button"
        onClick={() => setOpen(value => !value)}
        className="
          flex w-full items-center justify-between
          px-3.5 py-3
        "
      >
        <span className="flex items-center gap-2 text-xs text-gray-300">
          <Activity size={14} className="text-sky-400" />

          Agent activity

          <span className="
            rounded-full bg-white/[0.06]
            px-2 py-0.5 text-[10px] text-gray-500
          ">
            {events.length}
          </span>

          {live && (
            <span className="flex items-center gap-1.5 text-emerald-400">
              <span className="
                h-1.5 w-1.5 animate-pulse
                rounded-full bg-emerald-400
              " />
              Live
            </span>
          )}
        </span>

        <ChevronDown
          size={14}
          className={`
            text-gray-500 transition-transform
            ${open ? 'rotate-180' : ''}
          `}
        />
      </button>

      {open && (
        <div className="border-t border-white/[0.06] px-3.5 py-2">
          {events.map((event, index) => {
            const running =
              live &&
              (
                event.type === 'run_start' ||
                event.type === 'supervisor_started' ||
                event.type === 'response_started' ||
                event.type === 'agent_start' ||
                event.type === 'tool_start'
              )

            const failed = event.type === 'error'

            return (
              <div
                key={`${event.run_id}-${index}`}
                className="flex items-start gap-3 py-2"
              >
                <div className={`
                  mt-0.5 flex h-6 w-6 shrink-0
                  items-center justify-center rounded-md
                  ${failed
                    ? 'bg-red-400/10 text-red-400'
                    : running
                      ? 'bg-sky-400/10 text-sky-400'
                      : 'bg-emerald-400/10 text-emerald-400'
                  }
                `}>
                  {running
                    ? <Loader2 size={13} className="animate-spin" />
                    : getIcon(event)}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-xs text-gray-300">
                    {getLabel(event)}
                  </p>

                  {'message' in event &&
                    typeof event.message === 'string' &&
                    event.message.length > 0 && (
                      <p className="mt-1 text-xs text-gray-500">
                        {event.message}
                      </p>
                    )}
                </div>

                <span className="text-[10px] text-gray-600">
                  {running
                    ? 'Running'
                    : failed
                      ? 'Failed'
                      : 'Done'}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function ChatMessages({ messages, loading }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'end',
    })
  }, [messages])

  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-8 sm:px-8">

      {loading && (
        <div className="py-10 text-center text-sm text-gray-500">
          <Loader2 className="mx-auto mb-2 animate-spin" size={18} />
          Loading conversation...
        </div>
      )}

      {!loading && messages.length === 0 && (
        <div className="
          flex min-h-[45vh] flex-col
          items-center justify-center text-center
        ">
          <div className="
            mb-5 flex h-14 w-14 items-center justify-center
            rounded-2xl border border-sky-400/20
            bg-sky-400/[0.08]
          ">
            <Bot size={26} className="text-sky-400" />
          </div>

          <h2 className="text-xl font-semibold text-gray-100">
            What can I help you with?
          </h2>

          <p className="mt-2 max-w-sm text-sm leading-6 text-gray-500">
            Ask NOVA a question, explore an idea, or delegate a workflow.
          </p>
        </div>
      )}

      <div className="space-y-10">
        {messages.map(message => (
          <article key={message.id} className="w-full">

            {message.role === 'user' ? (
              <div className="flex justify-end">
                <div className="
                  max-w-[85%] rounded-2xl rounded-br-md
                  border border-white/[0.07]
                  bg-[#1b222b] px-5 py-3.5
                  text-sm leading-7 text-gray-200
                  sm:max-w-[78%]
                ">
                  <ChatMarkdown content={message.content} />
                </div>
              </div>
            ) : (
              <div className="flex gap-4">
                <div className="
                  mt-1 flex h-8 w-8 shrink-0
                  items-center justify-center rounded-xl
                  border border-sky-400/20 bg-sky-400/[0.08]
                ">
                  <Bot size={17} className="text-sky-400" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="mb-3 flex items-center gap-2">
                    <span className="text-sm font-semibold text-gray-100">
                      NOVA
                    </span>

                    {message.streaming && (
                      <span className="text-[10px] text-sky-400">
                        Generating
                      </span>
                    )}
                  </div>

                  <ActivityTimeline
                    events={message.events}
                    live={message.streaming ?? false}
                  />

                  {message.content ? (
                    <ChatMarkdown content={message.content} />
                  ) : message.streaming ? (
                    <div className="
                      flex items-center gap-2 py-2
                      text-xs text-gray-500
                    ">
                      <span className="
                        h-1.5 w-1.5 animate-pulse
                        rounded-full bg-sky-400
                      " />
                      NOVA is thinking...
                    </div>
                  ) : null}
                </div>
              </div>
            )}

          </article>
        ))}
      </div>

      <div ref={bottomRef} />
    </div>
  )
}
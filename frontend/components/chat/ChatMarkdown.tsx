'use client'

import { useState, type ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Check, Copy, Terminal } from 'lucide-react'

type Props = {
  content: string
}

function extractNodeText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node)
  }
  if (Array.isArray(node)) {
    return node.map(extractNodeText).join('')
  }
  if (node && typeof node === 'object' && 'props' in node) {
    const props = (node as { props?: { children?: ReactNode } }).props
    return extractNodeText(props?.children)
  }
  return ''
}

function CodeBlock({
  language,
  code,
}: {
  language: string
  code: string
}) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      const textarea = document.createElement('textarea')
      textarea.value = code
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      document.body.removeChild(textarea)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    }
  }

  return (
    <div className="group/code my-5 overflow-hidden rounded-2xl border border-[var(--border)] bg-[#0b0f14] shadow-[0_8px_28px_rgba(0,0,0,0.28)]">
      {/* Code Header Bar */}
      <div className="flex items-center justify-between border-b border-white/[0.07] bg-white/[0.03] px-4 py-2.5">
        <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-400">
          <Terminal size={13} className="text-[var(--accent)]" />
          <span className="tracking-wider uppercase">{language || 'code'}</span>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-white active:scale-95"
        >
          {copied ? (
            <>
              <Check size={12} className="text-emerald-400" />
              <span className="text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy size={12} />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>

      {/* Code Body */}
      <pre className="m-0 overflow-x-auto bg-transparent p-4 font-mono text-[13px] leading-[1.65] text-slate-200">
        <code>{code}</code>
      </pre>
    </div>
  )
}

export function ChatMarkdown({ content }: Props) {
  return (
    <div className="w-full max-w-none break-words text-[14.5px] leading-[1.75] text-[var(--foreground)]/90 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          /* Headings */
          h1: ({ children }) => (
            <h1 className="mt-7 mb-3.5 border-b border-[var(--border)] pb-2 text-[20px] font-bold tracking-[-0.02em] text-[var(--foreground)]">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mt-6 mb-3 text-[17px] font-semibold tracking-[-0.015em] text-[var(--foreground)]">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mt-5 mb-2 text-[15px] font-semibold tracking-[-0.01em] text-[var(--foreground)]">
              {children}
            </h3>
          ),

          /* Paragraphs */
          p: ({ children }) => (
            <p className="my-3.5 leading-[1.78] text-[var(--foreground)]/90">
              {children}
            </p>
          ),

          /* Emphasis & Bold */
          strong: ({ children }) => (
            <strong className="font-semibold text-[var(--foreground)]">
              {children}
            </strong>
          ),
          em: ({ children }) => (
            <em className="italic text-[var(--foreground)]/85">{children}</em>
          ),

          /* Links */
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[var(--accent)] underline decoration-[var(--accent)]/40 underline-offset-[3px] transition hover:decoration-[var(--accent)]"
            >
              {children}
            </a>
          ),

          /* Lists & List Items */
          ul: ({ children }) => (
            <ul className="my-3.5 list-disc space-y-2 pl-5 marker:text-[var(--accent)]/75">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="my-3.5 list-decimal space-y-2 pl-5 marker:font-medium marker:text-[var(--accent)]">
              {children}
            </ol>
          ),
          li: ({ children }) => (
            <li className="pl-1 leading-[1.75] text-[var(--foreground)]/90 [&>ol]:my-2 [&>p]:my-1.5 [&>ul]:my-2">
              {children}
            </li>
          ),

          /* Blockquotes / Callouts */
          blockquote: ({ children }) => (
            <blockquote className="my-4 rounded-r-xl border-l-[3px] border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-3 text-[14px] leading-[1.7] text-[var(--foreground)]/85 [&>p]:my-0">
              {children}
            </blockquote>
          ),

          /* Horizontal Divider */
          hr: () => (
            <hr className="my-6 border-0 border-t border-[var(--border)]" />
          ),

          /* Tables */
          table: ({ children }) => (
            <div className="my-5 w-full overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--panel)] shadow-sm">
              <table className="w-full border-collapse text-left text-[13px]">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="border-b border-[var(--border)] bg-[var(--panel2)] text-[11.5px] font-semibold tracking-wide text-[var(--foreground)] uppercase">
              {children}
            </thead>
          ),
          tbody: ({ children }) => (
            <tbody className="divide-y divide-[var(--border)]">
              {children}
            </tbody>
          ),
          tr: ({ children }) => (
            <tr className="transition-colors hover:bg-[var(--panel2)]/50">
              {children}
            </tr>
          ),
          th: ({ children }) => (
            <th className="px-4 py-3 font-semibold text-[var(--foreground)]">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-4 py-3 leading-[1.6] text-[var(--foreground)]/85">
              {children}
            </td>
          ),

          /* Inline Code vs Fenced Code Blocks */
          code: ({ className, children, ...props }) => {
            const match = /language-([\w-]+)/.exec(className || '')
            const rawText = extractNodeText(children).replace(/\n$/, '')
            const isBlock = Boolean(match) || rawText.includes('\n')

            if (isBlock) {
              return (
                <CodeBlock
                  language={match?.[1] ?? 'text'}
                  code={rawText}
                />
              )
            }

            return (
              <code
                {...props}
                className="rounded-md border border-[var(--border)] bg-[var(--panel2)] px-1.5 py-0.5 font-mono text-[12.5px] font-medium text-[var(--accent)]"
              >
                {children}
              </code>
            )
          },
          pre: ({ children }) => <>{children}</>,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}
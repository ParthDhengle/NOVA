
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

type Props = {
  content: string
}

export function ChatMarkdown({ content }: Props) {
  return (
    <div className="
      prose prose-invert max-w-none
      break-words
      prose-headings:font-semibold
      prose-headings:tracking-tight
      prose-headings:text-gray-100
      prose-h1:text-2xl
      prose-h2:text-xl
      prose-h3:text-lg
      prose-p:text-[14px]
      prose-p:leading-7
      prose-p:text-gray-300
      prose-strong:text-gray-100
      prose-a:text-sky-400
      prose-a:no-underline
      hover:prose-a:underline
      prose-li:text-gray-300
      prose-li:leading-7
      prose-blockquote:border-l-sky-400/60
      prose-blockquote:text-gray-400
      prose-hr:border-white/10
      prose-th:text-gray-200
      prose-td:text-gray-300
      prose-table:border-collapse
      prose-code:rounded-md
      prose-code:bg-white/[0.07]
      prose-code:px-1.5
      prose-code:py-0.5
      prose-code:text-sky-300
      prose-code:font-normal
      prose-pre:overflow-x-auto
      prose-pre:rounded-xl
      prose-pre:border
      prose-pre:border-white/[0.08]
      prose-pre:bg-[#10151c]
      prose-pre:p-4
      prose-pre:text-gray-200
    ">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ ...props }) => (
            <a
              {...props}
              target="_blank"
              rel="noopener noreferrer"
            />
          ),
          pre: ({ ...props }) => (
            <pre {...props} className="my-4" />
          ),
          table: ({ ...props }) => (
            <div className="my-4 w-full overflow-x-auto">
              <table {...props} />
            </div>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}

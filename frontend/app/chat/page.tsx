'use client'

import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { WorkspaceShell } from '@/components/layout/WorkspaceShell'
import { Chat } from '@/components/chat/Chat'

function ChatPageContent() {
  const searchParams = useSearchParams()
  const projectId = searchParams.get('project')
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0)

  return (
    <WorkspaceShell
      activeChatId={null}
      historyRefreshKey={historyRefreshKey}
    >
      <div className="flex h-full min-h-0 flex-col">
        <Chat
          initialChatId={null}
          projectId={projectId}
          onChatChanged={() => setHistoryRefreshKey(v => v + 1)}
        />
      </div>
    </WorkspaceShell>
  )
}

export default function ChatPage() {
  return (
    <Suspense fallback={null}>
      <ChatPageContent />
    </Suspense>
  )
}
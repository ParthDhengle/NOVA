'use client'

import { use, useState } from 'react'
import { WorkspaceShell } from '@/components/layout/WorkspaceShell'
import { Chat } from '@/components/chat/Chat'

export default function ChatDetailPage({
  params,
}: {
  params: Promise<{ chatId: string }>
}) {
  const { chatId } = use(params)
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0)

  return (
    <WorkspaceShell
      activeChatId={chatId}
      historyRefreshKey={historyRefreshKey}
    >
      <div className="flex h-full min-h-0 flex-col">
        <Chat
          initialChatId={chatId}
          projectId={null}
          onChatChanged={() => setHistoryRefreshKey(v => v + 1)}
        />
      </div>
    </WorkspaceShell>
  )
}
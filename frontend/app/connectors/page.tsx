'use client'

import { WorkspaceShell } from '@/components/layout/WorkspaceShell'
import { ConnectorsPage } from '@/components/connectors/ConnectorsPage'

export default function ConnectorsRoutePage() {
  return (
    <WorkspaceShell>
      <div className="h-full overflow-y-auto">
        <ConnectorsPage />
      </div>
    </WorkspaceShell>
  )
}
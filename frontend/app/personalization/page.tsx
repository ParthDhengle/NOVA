'use client'

import { WorkspaceShell } from '@/components/layout/WorkspaceShell'
import { PersonalizationPage } from '@/components/personalization/PersonalizationPage'

export default function PersonalizationRoutePage() {
  return (
    <WorkspaceShell>
      <div className="h-full overflow-y-auto">
        <PersonalizationPage />
      </div>
    </WorkspaceShell>
  )
}
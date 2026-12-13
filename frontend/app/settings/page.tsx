'use client'

import { WorkspaceShell } from '@/components/layout/WorkspaceShell'
import { SettingsPage } from '@/components/settings/SettingsPage'

export default function SettingsRoutePage() {
  return (
    <WorkspaceShell>
      <div className="h-full overflow-y-auto">
        <SettingsPage />
      </div>
    </WorkspaceShell>
  )
}
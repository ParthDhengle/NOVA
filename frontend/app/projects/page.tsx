'use client'

import { useRouter } from 'next/navigation'
import { WorkspaceShell } from '@/components/layout/WorkspaceShell'
import { ProjectsPage } from '@/components/projects/ProjectsPage'

export default function ProjectsRoutePage() {
  const router = useRouter()

  return (
    <WorkspaceShell>
      <div className="h-full overflow-y-auto">
        <ProjectsPage
          onNewChat={projectId =>
            router.push(
              projectId
                ? `/chat?project=${encodeURIComponent(projectId)}`
                : '/chat',
            )
          }
          onSelectChat={id => router.push(`/chat/${encodeURIComponent(id)}`)}
        />
      </div>
    </WorkspaceShell>
  )
}
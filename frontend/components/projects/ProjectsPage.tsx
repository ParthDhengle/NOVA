'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  FolderKanban,
  MessageSquare,
  MoreHorizontal,
  Plus,
  Upload,
  X,
} from 'lucide-react'
import { ApiError } from '@/lib/api/client'
import { filesApi } from '@/lib/api/files'
import { projectsApi, type CreateProjectRequest } from '@/lib/api/projects'
import type { Chat, Memory, Project, UploadedFile } from '@/lib/api/types'
import { IconButton } from '@/components/ui/IconButton'

type Props = {
  onNewChat: (projectId?: string) => void
  onSelectChat: (id: string) => void
}
type ProjectTab = 'chats' | 'files' | 'memory' | 'instructions'

export function ProjectsPage({ onNewChat, onSelectChat }: Props) {
  const [projects, setProjects] = useState<Project[]>([])
  const [selected, setSelected] = useState<Project | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [newDescription, setNewDescription] = useState('')
  const [instructions, setInstructions] = useState('')
  const [uploadMessage, setUploadMessage] = useState<string | null>(null)
  const [tab, setTab] = useState<ProjectTab>('chats')
  const [projectChats, setProjectChats] = useState<Chat[]>([])
  const [projectFiles, setProjectFiles] = useState<UploadedFile[]>([])
  const [projectMemories, setProjectMemories] = useState<Memory[]>([])
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [detailRetry, setDetailRetry] = useState(0)
  const fileInput = useRef<HTMLInputElement>(null)

  const load = useCallback(() => {
    setLoading(true)
    setError(null)
    projectsApi
      .list()
      .then(setProjects)
      .catch((cause: unknown) =>
        setError(
          cause instanceof ApiError
            ? cause.message
            : 'Unable to load projects.',
        ),
      )
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
  }, [load, retry])

  useEffect(() => {
    if (!selected) return
    let cancelled = false
    setDetailLoading(true)
    setDetailError(null)
    const loadDetails = async () => {
      try {
        if (tab === 'chats') {
          const chats = await projectsApi.chats(selected.id)
          if (!cancelled) setProjectChats(chats)
        } else if (tab === 'files') {
          const files = await projectsApi.files(selected.id)
          if (!cancelled) setProjectFiles(files)
        } else if (tab === 'memory') {
          const memories = await projectsApi.memories(selected.id)
          if (!cancelled) setProjectMemories(memories)
        }
      } catch (cause) {
        if (!cancelled) {
          setDetailError(
            cause instanceof Error
              ? cause.message
              : `Unable to load project ${tab}.`,
          )
        }
      } finally {
        if (!cancelled) setDetailLoading(false)
      }
    }
    void loadDetails()
    return () => {
      cancelled = true
    }
  }, [selected, tab, detailRetry])

  const createProject = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError(null)
    const project: CreateProjectRequest = {
      name: newName.trim(),
      description: newDescription.trim(),
      instructions: '',
    }
    try {
      const created = await projectsApi.create(project)
      setProjects(current => [created, ...current])
      setSelected(created)
      setInstructions(created.instructions)
      setCreating(false)
      setNewName('')
      setNewDescription('')
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to create project.',
      )
    } finally {
      setSaving(false)
    }
  }

  const saveInstructions = async () => {
    if (!selected) return
    setSaving(true)
    setError(null)
    try {
      const updated = await projectsApi.update(selected.id, { instructions })
      setSelected(updated)
      setProjects(current =>
        current.map(project => (project.id === updated.id ? updated : project)),
      )
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Unable to save project instructions.',
      )
    } finally {
      setSaving(false)
    }
  }

  const uploadFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (!selected) return
    setUploadMessage(null)
    let uploadedCount = 0
    for (const file of files) {
      try {
        await filesApi.upload(file, selected.id)
        uploadedCount += 1
      } catch (cause) {
        if (uploadedCount > 0) {
          setSelected(current =>
            current ? { ...current, files: current.files + uploadedCount } : current,
          )
          setProjects(current =>
            current.map(project =>
              project.id === selected.id
                ? { ...project, files: project.files + uploadedCount }
                : project,
            ),
          )
        }
        setUploadMessage(
          cause instanceof Error
            ? cause.message
            : `Unable to upload ${file.name}.`,
        )
        return
      }
    }
    setUploadMessage(
      `${uploadedCount} file${uploadedCount === 1 ? '' : 's'} uploaded.`,
    )
    setSelected(current =>
      current ? { ...current, files: current.files + uploadedCount } : current,
    )
    setProjects(current =>
      current.map(project =>
        project.id === selected.id
          ? { ...project, files: project.files + uploadedCount }
          : project,
      ),
    )
  }

  return (
    <div className="mx-auto max-w-[1050px] px-5 py-7 sm:px-10 sm:py-9">
      <header className="mb-7 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <span className="text-[10px] font-bold tracking-[0.12em] text-[var(--muted)] uppercase">
            Workspace
          </span>
          <h1 className="mt-1.5 mb-1 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl">
            Projects
          </h1>
          <p className="text-xs text-[var(--muted)] sm:text-sm">
            Keep conversations, files, instructions, and memory together.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreating(value => !value)}
          className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-3.5 text-xs font-bold text-[#071016] transition hover:brightness-110 active:scale-[0.99]"
        >
          <Plus size={15} strokeWidth={2.5} />
          <span>New project</span>
        </button>
      </header>

      {error && (
        <div
          role="alert"
          className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-[var(--danger)]/40 bg-[var(--panel)] px-3.5 py-2.5 text-xs text-[var(--danger)]"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setRetry(value => value + 1)}
            className="rounded-lg border border-[var(--border)] px-2.5 py-1 text-[var(--foreground)] transition hover:bg-[var(--panel2)]"
          >
            Retry
          </button>
        </div>
      )}

      {creating && (
        <form
          onSubmit={createProject}
          className="mb-6 grid max-w-[600px] gap-3.5 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 shadow-lg"
        >
          <label className="grid gap-1.5 text-xs font-medium text-[var(--muted)]">
            Project name
            <input
              value={newName}
              onChange={event => setNewName(event.target.value)}
              required
              className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] outline-none focus:border-[var(--accent)]"
            />
          </label>
          <label className="grid gap-1.5 text-xs font-medium text-[var(--muted)]">
            Description
            <input
              value={newDescription}
              onChange={event => setNewDescription(event.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] outline-none focus:border-[var(--accent)]"
            />
          </label>
          <div className="mt-1 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="h-9 rounded-lg px-3.5 text-xs text-[var(--muted)] transition hover:bg-[var(--panel2)] hover:text-[var(--foreground)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 rounded-lg bg-[var(--accent)] px-4 text-xs font-bold text-[#071016] transition hover:brightness-110 disabled:opacity-50"
            >
              {saving ? 'Creating…' : 'Create project'}
            </button>
          </div>
        </form>
      )}

      {loading && (
        <p className="py-4 text-xs text-[var(--muted)]">Loading projects…</p>
      )}

      {!loading && !error && projects.length === 0 && (
        <p className="py-10 text-center text-xs text-[var(--muted)]">
          No projects yet. Create a project to get started.
        </p>
      )}

      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
        {projects.map(project => {
          const isSelected = selected?.id === project.id
          return (
            <button
              type="button"
              key={project.id}
              onClick={() => {
                setSelected(project)
                setInstructions(project.instructions)
                setUploadMessage(null)
                setTab('chats')
              }}
              className={`relative rounded-xl border p-4.5 text-left transition ${
                isSelected
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border)] bg-[var(--panel)] hover:border-[var(--accent)]/60 hover:bg-[var(--panel2)]'
              }`}
            >
              <div className="grid h-8.5 w-8.5 place-items-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                <FolderKanban size={16} />
              </div>
              <h3 className="mt-3 mb-1.5 text-sm font-semibold text-[var(--foreground)]">
                {project.name}
              </h3>
              <p className="mb-4 line-clamp-2 text-xs leading-relaxed text-[var(--muted)]">
                {project.description || 'No description'}
              </p>
              <span className="text-[11px] text-[var(--muted)]">
                {project.chats} chats · {project.files} files
              </span>
              <MoreHorizontal
                size={16}
                className="absolute top-3.5 right-3 text-[var(--muted)]"
              />
            </button>
          )
        })}
      </div>

      {selected && (
        <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 shadow-xl">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[10px] font-bold tracking-[0.12em] text-[var(--muted)] uppercase">
                Project detail
              </span>
              <h2 className="mt-1 text-xl font-bold text-[var(--foreground)]">
                {selected.name}
              </h2>
            </div>
            <IconButton label="Close" onClick={() => setSelected(null)}>
              <X size={16} />
            </IconButton>
          </div>

          <div className="mt-4 -mx-5 flex gap-1 border-b border-[var(--border)] px-5">
            {(
              [
                ['chats', `Chats (${selected.chats})`],
                ['files', `Files (${selected.files})`],
                ['memory', 'Memory'],
                ['instructions', 'Instructions'],
              ] as [ProjectTab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`border-b-2 px-3 py-2.5 text-xs font-medium transition ${
                  tab === id
                    ? 'border-[var(--accent)] text-[var(--accent)]'
                    : 'border-transparent text-[var(--muted)] hover:text-[var(--foreground)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="pt-4">
            {detailLoading && (
              <p className="py-3 text-xs text-[var(--muted)]">
                Loading project {tab}…
              </p>
            )}

            {detailError && (
              <div
                role="alert"
                className="flex items-center gap-3 text-xs text-[var(--danger)]"
              >
                <span>{detailError}</span>
                <button
                  type="button"
                  onClick={() => setDetailRetry(value => value + 1)}
                  className="rounded-lg border border-[var(--border)] px-2.5 py-1 text-[var(--foreground)] hover:bg-[var(--panel2)]"
                >
                  Retry
                </button>
              </div>
            )}

            {!detailLoading && !detailError && tab === 'chats' && (
              <div className="space-y-2">
                {selected.description && (
                  <p className="mb-3 text-xs leading-relaxed text-[var(--muted)]">
                    {selected.description}
                  </p>
                )}
                {projectChats.map(chat => (
                  <button
                    type="button"
                    key={chat.id}
                    onClick={() => onSelectChat(chat.id)}
                    className="flex w-full items-center rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-left text-xs text-[var(--foreground)] transition hover:border-[var(--accent)]/50 hover:bg-[var(--panel2)]"
                  >
                    {chat.title}
                  </button>
                ))}
                {projectChats.length === 0 && (
                  <p className="py-4 text-center text-xs text-[var(--muted)]">
                    No conversations in this project.
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => onNewChat(selected.id)}
                  className="mt-2 inline-flex h-8.5 items-center gap-2 rounded-lg border border-[var(--border)] px-3 text-xs font-medium text-[var(--foreground)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
                >
                  <MessageSquare size={14} />
                  <span>Open project chat</span>
                </button>
              </div>
            )}

            {!detailLoading && !detailError && tab === 'files' && (
              <div className="space-y-2">
                {projectFiles.map(file => (
                  <div
                    key={file.id}
                    className="flex items-center justify-between border-t border-[var(--border)] py-2.5 first:border-t-0"
                  >
                    <span className="flex flex-col gap-0.5 text-xs font-medium text-[var(--foreground)]">
                      {file.name}
                      <small className="text-[11px] text-[var(--muted)]">
                        {file.content_type}
                      </small>
                    </span>
                  </div>
                ))}
                {projectFiles.length === 0 && (
                  <p className="py-4 text-center text-xs text-[var(--muted)]">
                    No files in this project.
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  className="mt-2 inline-flex h-8.5 items-center gap-2 rounded-lg border border-[var(--border)] px-3 text-xs font-medium text-[var(--foreground)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
                >
                  <Upload size={14} />
                  <span>Add files</span>
                </button>
                <input
                  ref={fileInput}
                  type="file"
                  multiple
                  hidden
                  onChange={uploadFiles}
                />
                {uploadMessage && (
                  <p role="status" className="mt-2 text-xs text-[var(--accent)]">
                    {uploadMessage}
                  </p>
                )}
              </div>
            )}

            {!detailLoading && !detailError && tab === 'memory' && (
              <div>
                {projectMemories.map(memory => (
                  <div
                    key={memory.id}
                    className="flex items-center justify-between border-t border-[var(--border)] py-3 first:border-t-0"
                  >
                    <span className="flex flex-col gap-1 text-xs text-[var(--foreground)]">
                      {memory.text}
                      <small className="text-[11px] text-[var(--muted)]">
                        {new Date(memory.created_at).toLocaleDateString()}
                      </small>
                    </span>
                  </div>
                ))}
                {projectMemories.length === 0 && (
                  <p className="py-4 text-center text-xs text-[var(--muted)]">
                    No memories in this project.
                  </p>
                )}
              </div>
            )}

            {!detailLoading && tab === 'instructions' && (
              <div className="space-y-3">
                <label className="grid gap-1.5 text-xs font-medium text-[var(--muted)]">
                  Instructions
                  <textarea
                    value={instructions}
                    onChange={event => setInstructions(event.target.value)}
                    className="min-h-[120px] w-full resize-y rounded-lg border border-[var(--border)] bg-[var(--background)] p-3 text-sm text-[var(--foreground)] outline-none focus:border-[var(--accent)]"
                  />
                </label>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void saveInstructions()}
                  className="inline-flex h-9 items-center justify-center rounded-lg bg-[var(--accent)] px-4 text-xs font-bold text-[#071016] transition hover:brightness-110 disabled:opacity-50"
                >
                  {saving ? 'Saving…' : 'Save instructions'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
import { apiRequest, apiResponse, jsonBody } from './client'
import type { Chat, ChatDetail, SendMessageRequest } from './types'

export type ChatUpdateRequest = Partial<Pick<Chat, 'title' | 'pinned'>> & {
  project_id?: string | number | null
}

export const chatApi = {
  // Get all conversations
  list: () => apiRequest<Chat[]>('/api/chat/conversations'),

  // Get one conversation
  get: (chatId: string, signal?: AbortSignal) =>
    apiRequest<ChatDetail>(`/api/chat/${encodeURIComponent(chatId)}`, {
      signal,
    }),

  // Update conversation (pin, title, project_id)
  update: (chatId: string, data: ChatUpdateRequest) =>
    apiRequest<Chat>(`/api/chat/${encodeURIComponent(chatId)}`, {
      method: 'PATCH',
      body: jsonBody(data),
    }),

  // Delete conversation
  remove: (chatId: string) =>
    apiRequest<{ message: string }>(`/api/chat/${encodeURIComponent(chatId)}`, {
      method: 'DELETE',
    }),

  // Single endpoint: send message & receive SSE stream
  sendMessageStream: (data: SendMessageRequest, signal: AbortSignal) =>
    apiResponse('/api/chat', {
      method: 'POST',
      headers: {
        Accept: 'text/event-stream',
        'Cache-Control': 'no-cache',
      },
      body: jsonBody(data),
      signal,
    }),

  // Resume paused LangGraph HITL tool approval & receive SSE stream
  approveToolStream: (
    chatId: string,
    data: { approved: boolean; arguments?: Record<string, unknown> },
    signal: AbortSignal,
  ) =>
    apiResponse(`/api/chat/${encodeURIComponent(chatId)}/approve`, {
      method: 'POST',
      headers: {
        Accept: 'text/event-stream',
        'Cache-Control': 'no-cache',
      },
      body: jsonBody(data),
      signal,
    }),
}
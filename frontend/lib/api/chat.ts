// lib/api/chat.ts

import { apiRequest, apiResponse, jsonBody } from './client'

import type {
  Chat,
  ChatDetail,
  SendMessageRequest,
  StartRunResponse,
} from './types'

export const chatApi = {
  // Get all conversations
  list: () => apiRequest<Chat[]>('/api/chat/conversations'),

  // Get one conversation
 get: (chatId: string, signal?: AbortSignal) =>
  apiRequest<ChatDetail>(
    `/api/chat/${encodeURIComponent(chatId)}`,
    { signal },
  ),

  // Start a new run
  start: (data: SendMessageRequest) =>
    apiRequest<StartRunResponse>('/api/chat/start_chat', {
      method: 'POST',
      body: jsonBody(data),
    }),

  // Connect to the run's SSE stream
  stream: (chatId: string, runId: string, signal: AbortSignal) =>
    apiResponse(
      `/api/chat/${encodeURIComponent(chatId)}/stream?run_id=${encodeURIComponent(runId)}`,
      {
        method: 'GET',
        headers: {
          Accept: 'text/event-stream',
          'Cache-Control': 'no-cache',
        },
        signal,
      },
    ),

  // Cancel a running execution
  cancel: (chatId: string, runId: string) =>
    apiRequest<void>(
      `/api/chat/${encodeURIComponent(chatId)}/cancel`,
      {
        method: 'POST',
        body: jsonBody({ run_id: runId }),
      },
    ),
}
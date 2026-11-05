export type User = {
  id: string
  email: string
  username: string
  avatar_url?: string | null
}

export type Agent = {
  id: string
  name: string
  description?: string
}

export type Model = {
  id: string
  name: string
  description?: string
}

export type Tool = {
  id: string
  name: string
  description?: string
  enabled: boolean
}

export type Connector = {
  id: string
  name: string
  description: string
  status: 'connected' | 'disconnected' | 'connecting' | 'error'
  enabled: boolean
  tools: string[]
  permissions: string[]
  authorization_url?: string | null
}
export type ApiErrorBody = {
  detail?: string | { message?: string; [key: string]: unknown } | unknown[]
  message?: string
  code?: string
}

export type Project = {
  id: string
  name: string
  description: string
  chats: number
  files: number
  instructions: string
}
export type ChatMode = 'Chat' | 'Research'

export type Chat = {
  id: string
  title: string
  created_at: string
  updated_at: string
  pinned: boolean
  archived: boolean
}

export type Source = {
  id: string
  title: string
  meta?: string
  url?: string
}
export type ChatMessageResponse = {
  id: string
  role: 'user' | 'assistant'
  content: string
  created_at: string
}

export type ChatDetail = Chat & {
  messages: ChatMessageResponse[]
  active_run_id?: string | null
}

export type SendMessageRequest = {
  message: string
  chat_id?: string
  project_id?: string
  agent_id?: string
  model_id?: string
  mode: ChatMode
  tool_ids: string[]
  connector_ids: string[]
  file_ids: string[]
}

export type StartRunResponse = {
  chat_id: string
  run_id: string
}

export type ApprovalField = {
  label: string
  type: 'text' | 'select'
  options?: string[]
}

export type Approval = {
  id: string
  title: string
  description: string
  action: string
  fields?: ApprovalField[]
}

export type AgentEvent =
  | { type: 'run_start'; run_id: string; message?: string }
  | { type: 'execution_mode'; run_id: string; mode: 'direct' | 'agent' }
  | { type: 'response_started'; run_id: string }
  | { type: 'response_completed'; run_id: string }
  | { type: 'supervisor_started'; run_id: string; message?: string }
  | { type: 'supervisor_completed'; run_id: string; message?: string }
  | { type: 'agent_start'; run_id: string; agent: string; message?: string }
  | { type: 'agent_token'; run_id: string; agent_id?: string; agent?: string; delta: string }
  | { type: 'agent_end'; run_id: string; agent: string; message?: string }
  | { type: 'agent_node_completed'; run_id: string; agent_id: string; node: string }
  | { type: 'agent_custom_event'; run_id: string; agent_id: string; [key: string]: unknown }
  | { type: 'tool_start'; run_id: string; agent?: string; tool: string; message?: string }
  | { type: 'tool_end'; run_id: string; agent?: string; tool: string; message?: string }
  | { type: 'message_delta'; run_id: string; delta: string }
  | { type: 'human_approval_required'; run_id: string; approval: Approval }
  | { type: 'node_completed'; run_id: string; node: string }
  | { type: 'run_cancelled'; run_id: string }
  | { type: 'error'; run_id: string; message: string }
  | { type: 'run_complete'; run_id: string }

export type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
  createdAt: string
  streaming?: boolean
  events: AgentEvent[]
}

export type Memory = {
  id: string
  text: string
  created_at: string
}

export type Personalization = {
  instructions: string
  memory_enabled: boolean
  response_length: 'Concise' | 'Balanced' | 'Detailed'
  tone: 'Professional' | 'Friendly' | 'Direct'
  technical_depth: 'Simple' | 'Advanced' | 'Expert'
  language: string
}

export type AppSettings = {
  theme: 'Dark' | 'Light' | 'System'
  accent_color: string
  enter_to_send: boolean
  default_agent_id: string | null
  default_model_id: string | null
  chat_history_enabled: boolean
  product_improvement_enabled: boolean
  source_citations_enabled: boolean
}

export type SearchResult = {
  id: string
  title: string
  type: 'chat' | 'project' | 'connector'
  resource_id: string
}

export type UploadedFile = {
  id: string
  name: string
  size: number
  content_type: string
}


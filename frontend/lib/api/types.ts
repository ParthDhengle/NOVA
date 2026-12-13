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

export type ConnectorAuthType = 'none' | 'api_key' | 'oauth'

export type ConnectorStatus =
  | 'connected'
  | 'disconnected'
  | 'pending_auth'
  | 'error'

export type Connector = {
  id: string
  name: string
  description: string | null
  server_url: string
  transport: string
  auth_type: ConnectorAuthType
  status: ConnectorStatus
  tools: string[]
  permissions: string[]
  authorization_url?: string | null
  last_error?: string | null
  created_at: string
  updated_at: string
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

export type ChatMode = 'Chat' | 'Research'

export type Approval = {
  id: string
  title: string
  description: string
  action: string
  fields?: {
    label: string
    type: 'text' | 'select'
    options?: string[]
  }[]
}

export type AgentEvent =
  | { type: 'chat_init'; chat_id: string }
  | { type: 'execution_mode'; mode: 'direct' | 'agent' }
  | {
      type: 'agent_token' | 'message_delta'
      delta: string
      agent_id?: string
      agent?: string
      node?: string
    }
  | { type: 'agent_start' | 'agent_end'; agent: string; message?: string }
  | { type: 'agent_node_completed'; agent_id: string; node: string }
  | { type: 'agent_custom_event'; agent_id: string; event: unknown }
  | {
      type: 'tool_start' | 'tool_end'
      tool: string
      agent?: string
      message?: string
    }
  | { type: 'human_approval_required'; approval: Approval }
  | { type: 'node_completed'; node: string }
  | { type: 'error'; message: string }
  | {
      type: 'run_start' | 'response_started'
      message?: string
      node?: string
    }
  | {
      type:
        | 'response_completed'
        | 'supervisor_started'
        | 'supervisor_completed'
        | 'run_cancelled'
        | 'run_complete'
    }

export type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
  createdAt: string
  streaming?: boolean
  events: AgentEvent[]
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
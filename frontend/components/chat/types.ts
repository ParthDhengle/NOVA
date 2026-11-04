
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

type BaseEvent<T extends string, Extra = {}> = { type: T; run_id: string } & Extra;

export type AgentEvent =
  | BaseEvent<'execution_mode', { mode: 'direct' | 'agent' }>
  | BaseEvent<'agent_token' | 'message_delta', { delta: string; agent_id?: string; agent?: string; node?: string }>
  | BaseEvent<'agent_start' | 'agent_end', { agent: string; message?: string }>
  | BaseEvent<'agent_node_completed', { agent_id: string; node: string }>
  | BaseEvent<'agent_custom_event', { agent_id: string; event: unknown }>
  | BaseEvent<'tool_start' | 'tool_end', { tool: string; agent?: string; message?: string }>
  | BaseEvent<'human_approval_required', { approval: Approval }>
  | BaseEvent<'node_completed', { node: string }>
  | BaseEvent<'error', { message: string }>
  | BaseEvent<'run_start' | 'response_started', { message?: string; node?: string }>
  | BaseEvent<
      | 'response_completed'
      | 'supervisor_started'
      | 'supervisor_completed'
      | 'run_cancelled'
      | 'run_complete'
    >;

export type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
  createdAt: string
  streaming?: boolean
  events: AgentEvent[]
}

export type StartChatRequest = {
  message: string
  chat_id?: string
  project_id?: string
  agent_id?: string
  model_id?: string
  mode: 'Chat' | 'Research'
  tool_ids: string[]
  connector_ids: string[]
  file_ids: string[]
}

export type StartChatResponse = {
  chat_id: string
  run_id: string
}

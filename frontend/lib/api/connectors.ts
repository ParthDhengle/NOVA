import { apiRequest, jsonBody } from './client'
import type { Connector } from './types'

function normalizeServer(server: Connector): Connector {
  return {
    ...server,
    tools: server.tools ?? [],
    permissions: server.permissions ?? [],
    authorization_url: server.authorization_url ?? null,
    last_error: server.last_error ?? null,
  }
}

export const connectorsApi = {
  async list(): Promise<Connector[]> {
    const servers = await apiRequest<Connector[]>('/api/mcp/servers/')
    return servers.map(normalizeServer)
  },

  async create(payload: unknown): Promise<Connector> {
    const server = await apiRequest<Connector>('/api/mcp/servers/', {
      method: 'POST',
      body: jsonBody(payload),
    })
    return normalizeServer(server)
  },

  async connect(id: string): Promise<Connector> {
    const server = await apiRequest<Connector>(
      `/api/mcp/servers/${encodeURIComponent(id)}/connect`,
      {
        method: 'POST',
      },
    )
    return normalizeServer(server)
  },

  async disconnect(id: string): Promise<Connector> {
    const server = await apiRequest<Connector>(
      `/api/mcp/servers/${encodeURIComponent(id)}/disconnect`,
      {
        method: 'POST',
      },
    )
    return normalizeServer(server)
  },

  async setEnabled(id: string, enabled: boolean): Promise<Connector> {
    const server = await apiRequest<Connector>(
      `/api/mcp/servers/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: jsonBody({ enabled }),
      },
    )
    return normalizeServer(server)
  },

  remove: (id: string) =>
    apiRequest<{ message: string }>(
      `/api/mcp/servers/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
      },
    ),
}
import { apiRequest, jsonBody } from './client'
import type { User } from './types'

export type Credentials = { email: string; password: string }
export type Registration = Credentials & { username: string }
export type LoginResponse = {
  token?: string
  access_token?: string
}

const TOKEN_KEY = 'nova_token'

export const authApi = {
  login: async (credentials: Credentials) => {
    const response = await apiRequest<LoginResponse>('/api/auth/login', {
      method: 'POST',
      body: jsonBody(credentials),
    })

    const jwt = response.token ?? response.access_token
    if (typeof window !== 'undefined' && jwt) {
      localStorage.setItem(TOKEN_KEY, jwt)
    }

    return apiRequest<User>('/api/auth/is_auth')
  },

  register: async (registration: Registration) => {
    await apiRequest<User>('/api/auth/register', {
      method: 'POST',
      body: jsonBody(registration),
    })

    return authApi.login({
      email: registration.email,
      password: registration.password,
    })
  },

  logout: async () => {
    try {
      await apiRequest<void>('/api/auth/logout', {
        method: 'POST',
      })
    } finally {
      if (typeof window !== 'undefined') {
        localStorage.removeItem(TOKEN_KEY)
      }
    }
  },

  currentUser: () => apiRequest<User>('/api/auth/is_auth'),
}
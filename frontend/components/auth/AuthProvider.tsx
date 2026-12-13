'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import { Loader2, Sparkles } from 'lucide-react'
import { ApiError } from '@/lib/api/client'
import { authApi, type Credentials, type Registration } from '@/lib/api/auth'
import type { User } from '@/lib/api/types'

type AuthContextValue = {
  user: User | null
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
  login: (credentials: Credentials) => Promise<void>
  register: (registration: Registration) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setUser(await authApi.currentUser())
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        setUser(null)
      } else {
        setError(
          cause instanceof Error ? cause.message : 'Unable to load your session.',
        )
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null)
      setError(null)
    }
    window.addEventListener('nova:unauthorized', onUnauthorized)
    return () => window.removeEventListener('nova:unauthorized', onUnauthorized)
  }, [])

  const login = useCallback(async (credentials: Credentials) => {
    setError(null)
    setUser(await authApi.login(credentials))
  }, [])

  const register = useCallback(async (registration: Registration) => {
    setError(null)
    setUser(await authApi.register(registration))
  }, [])

  const logout = useCallback(async () => {
    setError(null)
    try {
      await authApi.logout()
      setUser(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to sign out.')
    }
  }, [])

  const value = useMemo(
    () => ({ user, loading, error, refresh, login, register, logout }),
    [user, loading, error, refresh, login, register, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider.')
  return value
}

export function AuthGate({ children }: { children: ReactNode }) {
  const { user, loading, error, refresh, login, register } = useAuth()
  const [registering, setRegistering] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const email = String(formData.get('email') ?? '').trim()
    const password = String(formData.get('password') ?? '')
    setSubmitting(true)
    setFormError(null)
    try {
      if (registering) {
        await register({
          email,
          password,
          username: String(formData.get('name') ?? '').trim(),
        })
      } else {
        await login({ email, password })
      }
    } catch (cause) {
      setFormError(
        cause instanceof Error ? cause.message : 'Authentication failed.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <main
        role="status"
        className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 bg-[var(--background)] text-sm text-[var(--muted)]"
      >
        <Loader2 size={20} className="animate-spin text-[var(--accent)]" />
        <p>Checking your session…</p>
      </main>
    )
  }

  if (user) {
    return (
      <>
        {error && (
          <p
            role="alert"
            className="fixed top-3 right-3 z-50 max-w-sm rounded-xl border border-[var(--danger)]/40 bg-[var(--panel)] px-4 py-2.5 text-xs text-[var(--danger)] shadow-xl"
          >
            {error}
          </p>
        )}
        {children}
      </>
    )
  }

  if (error) {
    return (
      <main className="grid min-h-[100dvh] place-items-center bg-[var(--background)] p-6">
        <section className="flex w-full max-w-[390px] flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-7 shadow-2xl">
          <h1 className="text-center text-xl font-semibold text-[var(--foreground)]">
            Unable to connect
          </h1>
          <p role="alert" className="text-center text-xs text-[var(--danger)]">
            {error}
          </p>
          <button
            type="button"
            onClick={() => void refresh()}
            className="h-10 rounded-lg bg-[var(--accent)] px-4 text-xs font-bold text-[#071016] transition hover:brightness-110"
          >
            Retry
          </button>
        </section>
      </main>
    )
  }

  return (
    <main className="grid min-h-[100dvh] place-items-center bg-[var(--background)] p-6">
      <form
        onSubmit={submit}
        className="flex w-full max-w-[390px] flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-7 shadow-2xl"
      >
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--accent)]/25 bg-[var(--accent-soft)] text-[var(--accent)]">
          <Sparkles size={18} />
        </div>

        <span className="text-center text-[10px] font-bold tracking-[0.14em] text-[var(--muted)] uppercase">
          NOVA workspace
        </span>

        <h1 className="text-center text-xl font-semibold tracking-tight text-[var(--foreground)]">
          {registering ? 'Create your account' : 'Welcome back'}
        </h1>

        {registering && (
          <label className="flex flex-col gap-1.5 text-xs font-medium text-[var(--muted)]">
            Name
            <input
              name="name"
              autoComplete="name"
              required
              className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm text-[var(--foreground)] transition outline-none focus:border-[var(--accent)]"
            />
          </label>
        )}

        <label className="flex flex-col gap-1.5 text-xs font-medium text-[var(--muted)]">
          Email
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm text-[var(--foreground)] transition outline-none focus:border-[var(--accent)]"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-medium text-[var(--muted)]">
          Password
          <input
            name="password"
            type="password"
            autoComplete={registering ? 'new-password' : 'current-password'}
            required
            className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm text-[var(--foreground)] transition outline-none focus:border-[var(--accent)]"
          />
        </label>

        {formError && (
          <p role="alert" className="text-xs text-[var(--danger)]">
            {formError}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="mt-1 h-10 rounded-lg bg-[var(--accent)] px-4 text-xs font-bold text-[#071016] transition hover:brightness-110 disabled:opacity-50"
        >
          {submitting ? 'Please wait…' : registering ? 'Register' : 'Log in'}
        </button>

        <button
          type="button"
          onClick={() => {
            setRegistering(value => !value)
            setFormError(null)
          }}
          className="h-9 rounded-lg text-xs text-[var(--muted)] transition hover:bg-[var(--panel2)] hover:text-[var(--foreground)]"
        >
          {registering
            ? 'Already have an account? Log in'
            : 'Create an account'}
        </button>
      </form>
    </main>
  )
}
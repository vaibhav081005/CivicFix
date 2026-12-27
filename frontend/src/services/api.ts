import { supabase } from './supabase'
import type { HealthInfo } from '../types'

const BASE_URL = ((import.meta.env.VITE_API_BASE_URL as string) || 'http://localhost:8000/api/v1').replace(/\/+$/, '')
const ROOT_URL = BASE_URL.replace(/\/api\/v1$/, '')

export class ApiError extends Error {
  code: string
  status: number
  details?: unknown

  constructor(message: string, status: number, code = 'api_error', details?: unknown) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null
  const { data } = await supabase.auth.getSession()
  return data.session?.access_token ?? null
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = await getAccessToken()
  const headers = new Headers(options.headers)
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (!(options.body instanceof FormData) && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  let res: Response
  try {
    res = await fetch(`${BASE_URL}${path}`, { ...options, headers })
  } catch {
    throw new ApiError(
      'Unable to reach the CivicFix AI backend. Ensure the FastAPI server is running.',
      0,
      'network_error',
    )
  }

  if (!res.ok) {
    let payload: { error?: { code?: string; message?: string; details?: unknown } } | null = null
    try {
      payload = await res.json()
    } catch {
      payload = null
    }
    const err = payload?.error
    throw new ApiError(
      err?.message || `Request failed (${res.status})`,
      res.status,
      err?.code || 'http_error',
      err?.details,
    )
  }

  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

export const api = {
  get: <T>(path: string) => request<T>(path, { method: 'GET' }),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: 'POST',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: 'PATCH',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  upload: <T>(path: string, file: File) => {
    const fd = new FormData()
    fd.append('file', file)
    return request<T>(path, { method: 'POST', body: fd })
  },
  health: async (): Promise<HealthInfo> => {
    const res = await fetch(`${ROOT_URL}/health`)
    if (!res.ok) throw new Error('Backend health check failed')
    return (await res.json()) as HealthInfo
  },
}

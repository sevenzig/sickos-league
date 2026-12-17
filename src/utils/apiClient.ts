// HTTP client for the self-hosted API.
// Exposes a `db` object with a fluent query builder
// (from().select/insert/update/upsert/delete) used by call sites.

export const API_URL: string = import.meta.env.VITE_API_URL || '/api'

/** @deprecated Session uses HttpOnly cookie; kept for scripts that read Bearer from login JSON. */
const TOKEN_KEY = 'auth_token'

export interface ApiUser {
  id: string
  email: string
  username?: string | null
  created_at?: string
  is_platform_admin?: boolean
}

export interface ApiError {
  message: string
  code?: string
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

/** Optional: store Bearer for non-browser API clients; SPA session is cookie-based. */
export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token)
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY)
}

async function parseJson(res: Response): Promise<any> {
  const text = await res.text()
  try {
    return text ? JSON.parse(text) : {}
  } catch {
    return { error: { message: text || `HTTP ${res.status}` } }
  }
}

export async function apiFetch(
  path: string,
  options: { method?: string; body?: unknown; formData?: FormData } = {}
): Promise<{ status: number; json: any }> {
  const headers: Record<string, string> = {}
  const legacyToken = getToken()
  if (legacyToken) headers['Authorization'] = `Bearer ${legacyToken}`

  let body: BodyInit | undefined
  if (options.formData) {
    body = options.formData
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.body)
  }

  const res = await fetch(`${API_URL}${path}`, {
    method: options.method || (body !== undefined ? 'POST' : 'GET'),
    headers,
    body,
    credentials: 'include',
  })
  return { status: res.status, json: await parseJson(res) }
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export async function authSignUp(
  email: string,
  username: string,
  password: string
): Promise<{ user: ApiUser | null; error: ApiError | null }> {
  const { json } = await apiFetch('/auth/signup', { body: { email, username, password } })
  if (json.error) return { user: null, error: json.error }
  clearToken()
  return { user: json.user, error: null }
}

/** Sign in with username or email + password. */
export async function authSignIn(
  identifier: string,
  password: string
): Promise<{ user: ApiUser | null; error: ApiError | null }> {
  const { json } = await apiFetch('/auth/login', { body: { identifier, password } })
  if (json.error) return { user: null, error: json.error }
  clearToken()
  return { user: json.user, error: null }
}

export async function authGetUser(): Promise<{ user: ApiUser | null; error: ApiError | null }> {
  const { json, status } = await apiFetch('/auth/me')
  if (status === 401) {
    clearToken()
    return { user: null, error: null }
  }
  if (json.error) return { user: null, error: json.error }
  return { user: json.user, error: null }
}

export async function authSignOut(): Promise<void> {
  await apiFetch('/auth/logout', { method: 'POST', body: {} })
  clearToken()
}

/** Always succeeds at the HTTP layer when the account may or may not exist. */
export async function authForgotPassword(
  identifier: string
): Promise<{ error: ApiError | null; message: string | null }> {
  const { json } = await apiFetch('/auth/forgot-password', { body: { identifier } })
  if (json.error) return { error: json.error, message: null }
  return { error: null, message: typeof json.message === 'string' ? json.message : null }
}

/** Sets a new password from an emailed code and stores the returned session token. */
export async function authResetPassword(
  token: string,
  password: string
): Promise<{ user: ApiUser | null; error: ApiError | null }> {
  const { json } = await apiFetch('/auth/reset-password', { body: { token, password } })
  if (json.error) return { user: null, error: json.error }
  clearToken()
  return { user: json.user, error: null }
}

// ---------------------------------------------------------------------------
// Query builder: from().select/insert/update/upsert/delete
// with eq/in/order/limit/single/maybeSingle and { count, head }
// ---------------------------------------------------------------------------

interface QueryState {
  table: string
  action: 'select' | 'insert' | 'update' | 'upsert' | 'delete'
  select?: string
  filters: { op: 'eq' | 'in'; column: string; value: unknown }[]
  order: { column: string; ascending?: boolean }[]
  limit?: number
  single?: boolean
  maybeSingle?: boolean
  count?: 'exact'
  head?: boolean
  values?: unknown
  onConflict?: string
  returning?: boolean
}

export interface QueryResult<T = any> {
  data: T
  error: ApiError | null
  count: number | null
}

class QueryBuilder implements PromiseLike<QueryResult> {
  private state: QueryState

  constructor(table: string) {
    this.state = { table, action: 'select', filters: [], order: [] }
  }

  select(columns?: string, options?: { count?: 'exact'; head?: boolean }): this {
    if (this.state.action === 'select') {
      this.state.select = columns || '*'
      if (options?.count) this.state.count = options.count
      if (options?.head) this.state.head = options.head
    } else {
      this.state.returning = true
    }
    return this
  }

  insert(values: unknown): this {
    this.state.action = 'insert'
    this.state.values = values
    return this
  }

  upsert(values: unknown, options?: { onConflict?: string }): this {
    this.state.action = 'upsert'
    this.state.values = values
    this.state.onConflict = options?.onConflict
    return this
  }

  update(values: unknown): this {
    this.state.action = 'update'
    this.state.values = values
    return this
  }

  delete(): this {
    this.state.action = 'delete'
    return this
  }

  eq(column: string, value: unknown): this {
    this.state.filters.push({ op: 'eq', column, value })
    return this
  }

  in(column: string, values: unknown[]): this {
    this.state.filters.push({ op: 'in', column, value: values })
    return this
  }

  order(column: string, options?: { ascending?: boolean }): this {
    this.state.order.push({ column, ascending: options?.ascending })
    return this
  }

  limit(n: number): this {
    this.state.limit = n
    return this
  }

  single(): this {
    this.state.single = true
    return this
  }

  maybeSingle(): this {
    this.state.maybeSingle = true
    return this
  }

  private async execute(): Promise<QueryResult> {
    const { json } = await apiFetch('/db/query', { body: this.state })
    if (json.error) {
      return { data: null, error: json.error, count: null }
    }
    return { data: json.data ?? null, error: null, count: json.count ?? null }
  }

  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): PromiseLike<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected)
  }
}

export function from(table: string): QueryBuilder {
  return new QueryBuilder(table)
}

export async function rpc(
  fn: string,
  args: Record<string, unknown> = {}
): Promise<{ data: any; error: ApiError | null }> {
  const { json } = await apiFetch(`/rpc/${fn}`, { body: args })
  if (json.error) return { data: null, error: json.error }
  return { data: json.data ?? null, error: null }
}

// ---------------------------------------------------------------------------
// Photos
// ---------------------------------------------------------------------------

export async function uploadPhoto(file: File): Promise<string> {
  const formData = new FormData()
  formData.append('file', file)
  const { json } = await apiFetch('/photos', { method: 'POST', formData })
  if (json.error) throw new Error(json.error.message)
  return json.url
}

export async function deletePhoto(): Promise<void> {
  const { json } = await apiFetch('/photos', { method: 'DELETE' })
  if (json.error) throw new Error(json.error.message)
}

export async function uploadTeamPhoto(teamId: string, file: File): Promise<string> {
  const formData = new FormData()
  formData.append('file', file)
  const { json } = await apiFetch(`/photos/team/${teamId}`, { method: 'POST', formData })
  if (json.error) throw new Error(json.error.message)
  return json.url
}

/** Base URL for statically served photos (sibling of /api on the same host). */
export function photoUrl(pathname: string): string {
  const base = API_URL.replace(/\/api\/?$/, '')
  return `${base}${pathname.startsWith('/') ? '' : '/'}${pathname}`
}
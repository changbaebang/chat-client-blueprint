// The one way to the server (API-4): JSON, the header that names the user, ApiError and the notice of a 401.
// Streams (step 10) use the same header and errors. The web and the API share one origin, so paths are relative.
import { type ErrorCode, ERROR_CODES } from '../../shared/errors'

/** The server answered, and the answer is a failure. What that means is the caller's decision (API-6). */
export class ApiError extends Error {
  override readonly name = 'ApiError'
  readonly status: number
  readonly code: ErrorCode
  /** With duplicate_message: the message the server already has. */
  readonly messageId: string | undefined
  /** The id of the request that failed, by which the log of the server finds it (DESIGN 12). */
  readonly requestId: string | null

  constructor(status: number, code: ErrorCode, message: string, messageId?: string, requestId: string | null = null) {
    super(message)
    this.status = status
    this.code = code
    this.messageId = messageId
    this.requestId = requestId
  }
}

/** The X-Request-Id of an answer (docs/API.md section 1), or null when something else than the API answered. */
export const requestIdOf = (res: Response): string | null => res.headers.get('X-Request-Id')

let userId: string | null = null

/** The user whose id the requests from now on carry in X-User-Id (docs/API.md section 1), or nobody. */
export function setUserId(id: string | null): void {
  userId = id
}

const unauthorized = new Set<() => void>()

/** Calls the listener when the server refuses the current user (401). Returns the function that stops listening. */
export function onUnauthorized(listener: () => void): () => void {
  unauthorized.add(listener)
  return () => void unauthorized.delete(listener)
}

type RequestOptions = { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown; signal?: AbortSignal }

/**
 * Sends the request and returns the response of a success, for what reads it by itself: request() and the streams.
 * A failure the server answers with is thrown as ApiError; without an answer, the error of fetch itself is thrown
 * (also when the signal ends it).
 */
export async function open(path: string, { method = 'GET', body, signal }: RequestOptions = {}): Promise<Response> {
  const sentAs = userId
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (sentAs !== null) headers['X-User-Id'] = sentAs
  const res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal })

  if (!res.ok) {
    // A refusal that arrives after the user was changed says nothing about the new one.
    if (res.status === 401 && sentAs !== null && sentAs === userId) for (const listener of unauthorized) listener()
    throw await failureOf(res)
  }
  return res
}

/** The JSON of the answer to a request, or undefined for a 204. Fails like open(). */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const res = await open(path, options)
  const { signal } = options
  if (res.status === 204) return undefined as T
  try {
    return (await res.json()) as T
  } catch (error) {
    if (signal?.aborted) throw error
    throw new ApiError(res.status, 'internal_error', 'The answer could not be read', undefined, requestIdOf(res))
  }
}

/** The ApiError of a failed answer. Something between may answer instead of the API, without its error body. */
async function failureOf(res: Response): Promise<ApiError> {
  type Body = { error?: { code?: unknown; message?: unknown; messageId?: unknown } }
  const body = (await res.json().catch(() => null)) as Body | null
  const { code, message, messageId } = body?.error ?? {}
  const known = ERROR_CODES.find((each) => each === code)
  return new ApiError(
    res.status,
    known ?? 'internal_error',
    typeof message === 'string' ? message : 'The request failed',
    typeof messageId === 'string' ? messageId : undefined,
    requestIdOf(res),
  )
}

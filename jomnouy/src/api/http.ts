// One place that talks to the network. Every resource file in src/api/ uses it.
export const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000'

let authToken: string | null = null
let onUnauthorized: (() => void) | null = null

export function setAuthToken(token: string | null) {
  authToken = token
}

export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler
}

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export async function http<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  // Never force Content-Type: application/json for FormData; the browser sets the multipart boundary.
  if (init?.body instanceof FormData) {
    headers.delete('Content-Type')
  }
  const sentToken = authToken
  if (sentToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${sentToken}`)
  }

  let response: Response
  try {
    response = await fetch(BASE_URL + path, { ...init, headers })
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Is the backend running on port 3000?')
  }

  if (!response.ok) {
    // If our saved JWT was rejected (expired or invalid), clear the local session.
    if (response.status === 401 && sentToken && onUnauthorized) {
      onUnauthorized()
    }

    let message = `Request failed (${response.status})`
    try {
      const body = (await response.json()) as { message?: string | string[] }
      if (Array.isArray(body.message)) {
        message = body.message.join('. ')
      } else if (typeof body.message === 'string' && body.message) {
        message = body.message
      }
    } catch {
      // Keep the default status message when the error response is not JSON.
    }
    throw new ApiError(response.status, message)
  }

  // DELETE endpoints return 204 No Content with an empty body.
  if (response.status === 204) {
    return undefined as T
  }

  return (await response.json()) as T
}

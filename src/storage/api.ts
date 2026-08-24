const configuredApiOrigin: unknown = import.meta.env.VITE_API_ORIGIN
const apiOrigin = typeof configuredApiOrigin === 'string' ? configuredApiOrigin : ''

export function apiUrl(path: string): string {
    return `${apiOrigin}${path}`
}

/**
 * Resolves to null when the call did not succeed, so a caller can fall back to local state.
 * A success with no body answers with an empty object: 204 is a yes, not a failure.
 */
export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T | null> {
    const response = await fetch(apiUrl(path), { credentials: 'include', ...init })
    if (!response.ok) return null
    if (response.status === 204) return {} as T
    return (await response.json()) as T
}

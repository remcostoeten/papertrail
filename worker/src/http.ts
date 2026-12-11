import { type Env } from './env'

export const tokenAlphabet = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const textEncoder = new TextEncoder()

export function json(data: unknown, init?: ResponseInit): Response {
    const headers = new Headers(init?.headers)
    headers.set('content-type', 'application/json; charset=utf-8')
    return new Response(JSON.stringify(data), { ...init, headers })
}

export function redirect(location: string, headers?: Record<string, string>): Response {
    return new Response(null, { status: 302, headers: { location, ...headers } })
}

export function redirectWithCookies(location: string, cookies: string[]): Response {
    const headers = new Headers({ location })
    cookies.forEach(value => headers.append('set-cookie', value))
    return new Response(null, { status: 302, headers })
}

export function parseCookies(request: Request): Map<string, string> {
    const values = new Map<string, string>()
    const header = request.headers.get('cookie')
    if (!header) return values

    header.split(';').forEach(part => {
        const [name, ...value] = part.trim().split('=')
        if (!name || value.length === 0) return
        values.set(name, decodeURIComponent(value.join('=')))
    })
    return values
}

export function cookie(
    name: string,
    value: string,
    request: Request,
    options?: { maxAge?: number }
): string {
    const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : ''
    const maxAge = options?.maxAge === undefined ? '' : `; Max-Age=${options.maxAge}`
    return `${name}=${encodeURIComponent(value)}; HttpOnly; Path=/; SameSite=Lax${secure}${maxAge}`
}

export function appUrl(env: Env, path: string): URL {
    return new URL(path, env.APP_ORIGIN)
}

export function isSameOrigin(request: Request, env: Env): boolean {
    const origin = request.headers.get('origin')
    return !origin || origin === env.APP_ORIGIN
}

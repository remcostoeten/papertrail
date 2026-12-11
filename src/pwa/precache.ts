type BundleChunk = {
    type: 'chunk'
    fileName: string
    code: string
    imports: string[]
    dynamicImports: string[]
}

type BundleAsset = {
    type: 'asset'
    fileName: string
    source: string | Uint8Array
}

export type BundleFiles = Record<string, BundleChunk | BundleAsset>

export type ServiceWorkerManifest = {
    version: string
    precache: string[]
}

const SHELL_PAGE = 'app.html'
const SHELL_URL = '/app'
const PUBLIC_FILES = [
    '/site.webmanifest',
    '/favicon.ico',
    '/icon-192.png',
    '/icon-512.png',
    '/icon-maskable-512.png'
]
const ASSET_REFERENCE = /assets\/[\w.-]+/g

function text(file: BundleChunk | BundleAsset): string {
    if (file.type === 'chunk') return file.code
    if (typeof file.source === 'string') return file.source
    return /\.(css|html|js)$/.test(file.fileName) ? new TextDecoder().decode(file.source) : ''
}

function fnv1a(input: string): string {
    let hash = 0x811c9dc5
    for (let i = 0; i < input.length; i++) {
        hash ^= input.charCodeAt(i)
        hash = Math.imul(hash, 0x01000193)
    }
    return (hash >>> 0).toString(16).padStart(8, '0')
}

/**
 * @name shellFiles
 * @description Lists every built file the editor can load: the chunks and assets `app.html`
 * references, followed through static and dynamic imports and through asset paths named in
 * the code and CSS. Files only the landing, share or static pages use stay out.
 * @example
 * const files = shellFiles(bundle)
 */
export function shellFiles(bundle: BundleFiles): string[] {
    const page = bundle[SHELL_PAGE]
    if (!page) throw new Error(`${SHELL_PAGE} is missing from the bundle`)
    const seen = new Set<string>()
    const queue = [page]
    while (queue.length) {
        const file = queue.pop()
        if (!file) break
        const next = [...(text(file).match(ASSET_REFERENCE) ?? [])]
        if (file.type === 'chunk') next.push(...file.imports, ...file.dynamicImports)
        for (const name of next) {
            const found = bundle[name]
            if (!found || seen.has(name) || name === SHELL_PAGE) continue
            seen.add(name)
            queue.push(found)
        }
    }
    return [...seen].sort().map(name => `/${name}`)
}

/**
 * @name serviceWorkerManifest
 * @description The precache list and cache version for a build. The version changes whenever
 * the editor's HTML or any file it loads does, so each deploy gets a fresh cache.
 * @example
 * const { version, precache } = serviceWorkerManifest(bundle)
 */
export function serviceWorkerManifest(bundle: BundleFiles): ServiceWorkerManifest {
    const page = bundle[SHELL_PAGE]
    const html = page ? text(page) : ''
    const precache = [SHELL_URL, ...PUBLIC_FILES, ...shellFiles(bundle)]
    return { version: fnv1a(`${html}\n${precache.join('\n')}`), precache }
}

/**
 * @name serviceWorkerSource
 * @description Prepends the build's manifest to the service worker template.
 * @example
 * writeFileSync('dist/sw.js', serviceWorkerSource(template, bundle))
 */
export function serviceWorkerSource(template: string, bundle: BundleFiles): string {
    const manifest = serviceWorkerManifest(bundle)
    return `self.__PAPERTRAIL_SW__ = ${JSON.stringify(manifest)}\n${template}`
}

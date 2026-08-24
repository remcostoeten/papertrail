import { STYLE_FILES } from './fonts'
import type { FamilySlug, StyleIndex } from './fonts'

/**
 * The bundler resolves every vendored face to a URL at build time, so the PDF writer
 * fetches exactly the file the stylesheet renders with. Eager, because it only
 * collects URL strings — the font bytes are still downloaded on demand.
 */
const URLS: Record<string, string> = import.meta.glob('../assets/fonts/*.woff', {
    query: '?url',
    import: 'default',
    eager: true
})

export function fontUrl(slug: FamilySlug, style: StyleIndex): string {
    const name = `${slug}-${STYLE_FILES[style]}.woff`
    const found = Object.entries(URLS).find(([path]) => path.endsWith(`/${name}`))
    if (!found) throw new Error(`no bundled font asset for ${name}`)
    return found[1]
}

export async function fetchFontBytes(slug: FamilySlug, style: StyleIndex): Promise<Uint8Array> {
    const response = await fetch(fontUrl(slug, style))
    if (!response.ok) throw new Error(`could not load ${slug} ${STYLE_FILES[style]}`)
    return new Uint8Array(await response.arrayBuffer())
}

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseTtf } from '@/font/parse'
import { woffToSfnt } from '@/font/woff'
import { FAMILY_NAMES, STYLE_FILES, isFontRegistered, registerFont } from '@/pdf/fonts'
import type { FamilySlug, StyleIndex } from '@/pdf/fonts'

const SLUGS: FamilySlug[] = ['source-serif-4', 'public-sans', 'fraunces', 'source-sans-3']

export function fontPath(slug: FamilySlug, style: StyleIndex): string {
    return join(process.cwd(), 'src', 'assets', 'fonts', `${slug}-${STYLE_FILES[style]}.woff`)
}

/** Registers every vendored face straight from disk, bypassing the bundler's URL map. */
export async function loadTestFonts(): Promise<void> {
    for (const slug of SLUGS) {
        for (let i = 0; i < STYLE_FILES.length; i++) {
            const style = i as StyleIndex
            if (isFontRegistered(slug, style)) continue
            const woff = new Uint8Array(readFileSync(fontPath(slug, style)))
            registerFont(slug, style, parseTtf(await woffToSfnt(woff), FAMILY_NAMES[slug]))
        }
    }
}

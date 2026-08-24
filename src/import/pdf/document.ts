import { noop } from '@/shared/noop'
import { decodeStream } from './filters'
import { Lexer, isDict, isName, isRef, isStream } from './objects'
import type { PdfDict, PdfStream, PdfValue } from './objects'

const ENDSTREAM = 'endstream'

function latin1(bytes: Uint8Array): string {
    return new TextDecoder('iso-8859-1').decode(bytes)
}

function indexOfAt(text: string, needle: string, from: number): number {
    return text.indexOf(needle, from)
}

type Slot = {
    /** Where in the file the object was found; a later revision of the same number wins. */
    offset: number
    parse: () => PdfValue
}

/**
 * A PDF read by scanning for `N G obj` markers rather than by following the cross-reference
 * table. Real-world resumes come out of a dozen exporters, plenty of which write a table
 * that does not survive a later edit, and every one of those files is still readable this
 * way. Objects found later in the file win, which is what an incremental update means.
 */
export class PdfDocument {
    private readonly bytes: Uint8Array
    private readonly text: string
    private readonly slots = new Map<number, Slot>()
    private readonly cache = new Map<number, PdfValue>()
    readonly trailers: PdfDict[] = []

    private constructor(bytes: Uint8Array) {
        this.bytes = bytes
        this.text = latin1(bytes)
    }

    static async open(buffer: ArrayBuffer): Promise<PdfDocument> {
        const doc = new PdfDocument(new Uint8Array(buffer))
        doc.scan()
        await doc.expandObjectStreams()
        return doc
    }

    private streamEnd(dict: PdfDict, start: number): number {
        const declared = this.resolve(dict.get('Length') ?? null)
        if (
            typeof declared === 'number' &&
            declared >= 0 &&
            start + declared <= this.bytes.length
        ) {
            const tail = this.text.slice(start + declared, start + declared + 20)
            if (/^[\s]{0,4}endstream/.test(tail)) return start + declared
        }
        const found = indexOfAt(this.text, ENDSTREAM, start)
        if (found < 0) return this.bytes.length
        let end = found
        if (this.text[end - 1] === '\n') end -= 1
        if (this.text[end - 1] === '\r') end -= 1
        return end
    }

    private parseAt(offset: number): PdfValue {
        const lexer = new Lexer(this.bytes, offset)
        const value = lexer.nextObject()
        if (value === undefined) return null
        if (
            typeof value === 'object' &&
            value !== null &&
            'kind' in value &&
            value.kind === 'keyword'
        ) {
            return null
        }
        if (!isDict(value)) return value

        lexer.skipWhite()
        if (this.text.startsWith('stream', lexer.at)) {
            let start = lexer.at + 'stream'.length
            if (this.text[start] === '\r') start += 1
            if (this.text[start] === '\n') start += 1
            const end = this.streamEnd(value, start)
            const stream: PdfStream = {
                kind: 'stream',
                dict: value,
                raw: this.bytes.subarray(start, end)
            }
            return stream
        }
        return value
    }

    private scan(): void {
        const marker = /(\d+)[\s]+(\d+)[\s]+obj\b/g
        for (;;) {
            const match = marker.exec(this.text)
            if (!match) break
            const num = Number(match[1])
            const offset = match.index + match[0].length
            this.slots.set(num, { offset, parse: () => this.parseAt(offset) })
        }

        const trailer = /trailer\b/g
        for (;;) {
            const match = trailer.exec(this.text)
            if (!match) break
            const dict = new Lexer(this.bytes, match.index + match[0].length).nextObject()
            if (isDict(dict)) this.trailers.push(dict)
        }
    }

    /**
     * Objects a PDF 1.5+ writer packed into an `ObjStm`. They are registered under the
     * container's own file offset so the same "later wins" rule decides between a packed
     * object and a loose one of the same number.
     */
    private async expandObjectStreams(): Promise<void> {
        const containers = [...this.slots.entries()]
        for (const [num, slot] of containers) {
            let container: PdfValue
            try {
                container = this.get(num)
            } catch {
                continue
            }
            if (!isStream(container)) continue
            const type = this.resolve(container.dict.get('Type') ?? null)
            if (isName(type, 'XRef')) this.trailers.push(container.dict)
            if (!isName(type, 'ObjStm')) continue

            let data: Uint8Array
            try {
                data = await this.streamData(container)
            } catch {
                continue
            }
            const count = this.number(container.dict.get('N') ?? null, 0)
            const first = this.number(container.dict.get('First') ?? null, 0)
            const header = new Lexer(data, 0)
            const pairs: [number, number][] = []
            for (let i = 0; i < count; i += 1) {
                const id = header.next()
                const at = header.next()
                if (typeof id !== 'number' || typeof at !== 'number') break
                pairs.push([id, at])
            }
            pairs.forEach(([id, at]) => {
                const existing = this.slots.get(id)
                if (existing && existing.offset > slot.offset) return
                this.slots.set(id, {
                    offset: slot.offset,
                    parse: () => {
                        const value = new Lexer(data, first + at).nextObject()
                        if (value === undefined) return null
                        if (typeof value === 'object' && value !== null && 'kind' in value) {
                            if (value.kind === 'keyword') return null
                        }
                        return value
                    }
                })
                this.cache.delete(id)
            })
        }
    }

    get(num: number): PdfValue {
        if (this.cache.has(num)) return this.cache.get(num) ?? null
        // Seeded before parsing so a self-referential /Length cannot recurse forever.
        this.cache.set(num, null)
        const slot = this.slots.get(num)
        if (!slot) return null
        let value: PdfValue = null
        try {
            value = slot.parse()
        } catch {
            noop()
        }
        this.cache.set(num, value)
        return value
    }

    resolve(value: PdfValue): PdfValue {
        let current = value
        for (let hops = 0; isRef(current) && hops < 32; hops += 1) current = this.get(current.num)
        return isRef(current) ? null : current
    }

    number(value: PdfValue, fallback: number): number {
        const resolved = this.resolve(value)
        return typeof resolved === 'number' ? resolved : fallback
    }

    dict(value: PdfValue): PdfDict | null {
        const resolved = this.resolve(value)
        if (isDict(resolved)) return resolved
        if (isStream(resolved)) return resolved.dict
        return null
    }

    streamData(stream: PdfStream): Promise<Uint8Array> {
        return decodeStream(stream.dict, stream.raw, value => this.resolve(value))
    }

    get encrypted(): boolean {
        return this.trailers.some(trailer => this.resolve(trailer.get('Encrypt') ?? null) !== null)
    }

    private catalog(): PdfDict | null {
        for (let i = this.trailers.length - 1; i >= 0; i -= 1) {
            const root = this.dict(this.trailers[i]?.get('Root') ?? null)
            if (root && this.resolve(root.get('Pages') ?? null) !== null) return root
        }
        for (const num of this.slots.keys()) {
            const value = this.dict(this.get(num))
            if (value && isName(this.resolve(value.get('Type') ?? null), 'Catalog')) return value
        }
        return null
    }

    /**
     * The pages in reading order, each carrying the resources and box it inherits from its
     * ancestors. Falls back to every loose `/Type /Page` object when the tree is unusable.
     */
    pages(): PdfDict[] {
        const root = this.catalog()
        const tree = root ? this.dict(root.get('Pages') ?? null) : null
        const found: PdfDict[] = []
        const seen = new Set<PdfDict>()

        const walk = (node: PdfDict | null, inherited: PdfDict): void => {
            if (!node || seen.has(node) || found.length > 200) return
            seen.add(node)
            const merged: PdfDict = new Map(inherited)
            ;['Resources', 'MediaBox', 'CropBox', 'Rotate'].forEach(key => {
                const value = node.get(key)
                if (value !== undefined) merged.set(key, value)
            })

            const kids = this.resolve(node.get('Kids') ?? null)
            if (Array.isArray(kids)) {
                kids.forEach(kid => walk(this.dict(kid), merged))
                return
            }
            const page: PdfDict = new Map(merged)
            node.forEach((value, key) => {
                if (
                    key !== 'Resources' &&
                    key !== 'MediaBox' &&
                    key !== 'CropBox' &&
                    key !== 'Rotate'
                ) {
                    page.set(key, value)
                }
            })
            found.push(page)
        }

        walk(tree, new Map())
        if (found.length) return found

        for (const num of [...this.slots.keys()].sort((a, b) => a - b)) {
            const value = this.dict(this.get(num))
            if (value && isName(this.resolve(value.get('Type') ?? null), 'Page')) found.push(value)
        }
        return found
    }
}

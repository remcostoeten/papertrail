/**
 * Big-endian reading and writing primitives for sfnt (TrueType) binaries.
 *
 * A `Cursor` is a DataView plus a mutable position, so a parser reads a run of
 * fields without recomputing offsets. A `Buf` is a growable byte sink.
 */

export type Cursor = {
    view: DataView
    pos: number
}

export function cursorAt(bytes: Uint8Array, pos = 0): Cursor {
    return { view: new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), pos }
}

export function u8(c: Cursor): number {
    const v = c.view.getUint8(c.pos)
    c.pos += 1
    return v
}

export function u16(c: Cursor): number {
    const v = c.view.getUint16(c.pos)
    c.pos += 2
    return v
}

export function i16(c: Cursor): number {
    const v = c.view.getInt16(c.pos)
    c.pos += 2
    return v
}

export function u32(c: Cursor): number {
    const v = c.view.getUint32(c.pos)
    c.pos += 4
    return v
}

export function i32(c: Cursor): number {
    const v = c.view.getInt32(c.pos)
    c.pos += 4
    return v
}

/** A 16.16 fixed-point number, as used by `post.italicAngle`. */
export function fixed(c: Cursor): number {
    return i32(c) / 65536
}

export function tag(c: Cursor): string {
    let out = ''
    for (let i = 0; i < 4; i++) out += String.fromCharCode(u8(c))
    return out
}

export type Buf = {
    bytes: Uint8Array
    length: number
}

export function newBuf(capacity = 1024): Buf {
    return { bytes: new Uint8Array(capacity), length: 0 }
}

function reserve(buf: Buf, extra: number): void {
    const needed = buf.length + extra
    if (needed <= buf.bytes.length) return
    let size = buf.bytes.length || 1024
    while (size < needed) size *= 2
    const grown = new Uint8Array(size)
    grown.set(buf.bytes.subarray(0, buf.length))
    buf.bytes = grown
}

export function putU8(buf: Buf, value: number): void {
    reserve(buf, 1)
    buf.bytes[buf.length] = value & 0xff
    buf.length += 1
}

export function putU16(buf: Buf, value: number): void {
    reserve(buf, 2)
    buf.bytes[buf.length] = (value >> 8) & 0xff
    buf.bytes[buf.length + 1] = value & 0xff
    buf.length += 2
}

export function putU32(buf: Buf, value: number): void {
    reserve(buf, 4)
    buf.bytes[buf.length] = (value >>> 24) & 0xff
    buf.bytes[buf.length + 1] = (value >>> 16) & 0xff
    buf.bytes[buf.length + 2] = (value >>> 8) & 0xff
    buf.bytes[buf.length + 3] = value & 0xff
    buf.length += 4
}

export function putBytes(buf: Buf, src: Uint8Array): void {
    reserve(buf, src.length)
    buf.bytes.set(src, buf.length)
    buf.length += src.length
}

/** Pads to the next 4-byte boundary, which every sfnt table must sit on. */
export function padTo4(buf: Buf): void {
    while (buf.length % 4 !== 0) putU8(buf, 0)
}

export function takeBytes(buf: Buf): Uint8Array {
    return buf.bytes.slice(0, buf.length)
}

export function putAscii(buf: Buf, text: string): void {
    for (let i = 0; i < text.length; i++) putU8(buf, text.charCodeAt(i) & 0xff)
}

/** Big-endian UTF-16, the encoding every `name` record we emit uses. */
export function putUtf16(buf: Buf, text: string): void {
    for (let i = 0; i < text.length; i++) putU16(buf, text.charCodeAt(i))
}

/** The sfnt checksum: the sum of the table's big-endian uint32 words, mod 2^32. */
export function checksum(bytes: Uint8Array, start: number, length: number): number {
    let sum = 0
    const end = start + length
    for (let i = start; i < end; i += 4) {
        const b0 = bytes[i] ?? 0
        const b1 = bytes[i + 1] ?? 0
        const b2 = bytes[i + 2] ?? 0
        const b3 = bytes[i + 3] ?? 0
        sum = (sum + (((b0 << 24) | (b1 << 16) | (b2 << 8) | b3) >>> 0)) >>> 0
    }
    return sum >>> 0
}

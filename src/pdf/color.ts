export function fmt(n: number): string {
    return String(Math.round(n * 100) / 100)
}

export function parseHex(hex: string): [number, number, number] {
    let h = String(hex || '')
        .trim()
        .replace('#', '')
    if (h.length === 3) {
        h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2)
    }
    if (!/^[0-9a-f]{6}$/i.test(h)) h = '1a1a1a'
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}

/** PDF device-RGB operand string, e.g. "0.05 0.46 0.41". */
export function rgbOf(hex: string): string {
    return parseHex(hex)
        .map(v => fmt(v / 255))
        .join(' ')
}

export function mixWhite(hex: string, amount: number): string {
    return parseHex(hex)
        .map(v => fmt((v * amount + 255 * (1 - amount)) / 255))
        .join(' ')
}

/** Unicode code point -> WinAnsi byte, for the characters that differ from Latin-1. */
const WIN_EXTRA: Record<number, number> = {
  0x20ac: 128,
  0x201a: 130,
  0x0192: 131,
  0x201e: 132,
  0x2026: 133,
  0x2020: 134,
  0x2021: 135,
  0x02c6: 136,
  0x2030: 137,
  0x0160: 138,
  0x2039: 139,
  0x0152: 140,
  0x017d: 142,
  0x2018: 145,
  0x2019: 146,
  0x201c: 147,
  0x201d: 148,
  0x2022: 149,
  0x2013: 150,
  0x2014: 151,
  0x02dc: 152,
  0x2122: 153,
  0x0161: 154,
  0x203a: 155,
  0x0153: 156,
  0x017e: 158,
  0x0178: 159,
}

const WIN_REVERSE: Record<number, string> = (() => {
  const map: Record<number, string> = {}
  Object.keys(WIN_EXTRA).forEach(uni => {
    const code = Number(uni)
    const byte = WIN_EXTRA[code]
    if (byte !== undefined) map[byte] = String.fromCharCode(code)
  })
  return map
})()

export function winChar(code: number): string {
  return WIN_REVERSE[code] ?? String.fromCharCode(code)
}

/** Folds a JS string down to the WinAnsi byte range the base-14 fonts can render. */
export function toWin(str: string): string {
  let out = ''
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i)
    if (c === 9 || c === 10 || c === 13 || c === 0xa0) {
      out += ' '
      continue
    }
    if (c >= 32 && c <= 126) {
      out += str.charAt(i)
      continue
    }
    const extra = WIN_EXTRA[c]
    if (extra) {
      out += String.fromCharCode(extra)
      continue
    }
    if (c >= 161 && c <= 255) {
      out += str.charAt(i)
      continue
    }
    out += '?'
  }
  return out
}

export function pdfEscape(win: string): string {
  return (
    win
      .replace(/[\\()]/g, '\\$&')
      // eslint-disable-next-line no-control-regex -- PDF string literals must escape control bytes
      .replace(/[\x00-\x1f\x7f]/g, ch => `\\${`00${ch.charCodeAt(0).toString(8)}`.slice(-3)}`)
  )
}

export function latin1Bytes(str: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(str.length))
  for (let i = 0; i < str.length; i++) bytes[i] = str.charCodeAt(i) & 0xff
  return bytes
}

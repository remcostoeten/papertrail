const ASCII_NAMES =
    'space exclam quotedbl numbersign dollar percent ampersand quotesingle parenleft parenright ' +
    'asterisk plus comma hyphen period slash zero one two three four five six seven eight nine ' +
    'colon semicolon less equal greater question at A B C D E F G H I J K L M N O P Q R S T U V ' +
    'W X Y Z bracketleft backslash bracketright asciicircum underscore grave a b c d e f g h i j ' +
    'k l m n o p q r s t u v w x y z braceleft bar braceright asciitilde'

const LATIN1_NAMES =
    'space exclamdown cent sterling currency yen brokenbar section dieresis copyright ordfeminine ' +
    'guillemotleft logicalnot hyphen registered macron degree plusminus twosuperior threesuperior ' +
    'acute mu paragraph periodcentered cedilla onesuperior ordmasculine guillemotright onequarter ' +
    'onehalf threequarters questiondown Agrave Aacute Acircumflex Atilde Adieresis Aring AE ' +
    'Ccedilla Egrave Eacute Ecircumflex Edieresis Igrave Iacute Icircumflex Idieresis Eth Ntilde ' +
    'Ograve Oacute Ocircumflex Otilde Odieresis multiply Oslash Ugrave Uacute Ucircumflex ' +
    'Udieresis Yacute Thorn germandbls agrave aacute acircumflex atilde adieresis aring ae ' +
    'ccedilla egrave eacute ecircumflex edieresis igrave iacute icircumflex idieresis eth ntilde ' +
    'ograve oacute ocircumflex otilde odieresis divide oslash ugrave uacute ucircumflex udieresis ' +
    'yacute thorn ydieresis'

/** The 0x80–0x9F band, where WinAnsi departs from Latin-1. */
const WIN_HIGH: Record<number, string> = {
    128: 'Euro',
    130: 'quotesinglbase',
    131: 'florin',
    132: 'quotedblbase',
    133: 'ellipsis',
    134: 'dagger',
    135: 'daggerdbl',
    136: 'circumflex',
    137: 'perthousand',
    138: 'Scaron',
    139: 'guilsinglleft',
    140: 'OE',
    142: 'Zcaron',
    145: 'quoteleft',
    146: 'quoteright',
    147: 'quotedblleft',
    148: 'quotedblright',
    149: 'bullet',
    150: 'endash',
    151: 'emdash',
    152: 'tilde',
    153: 'trademark',
    154: 'scaron',
    155: 'guilsinglright',
    156: 'oe',
    158: 'zcaron',
    159: 'Ydieresis'
}

const MAC_HIGH =
    'ÄÅÇÉÑÖÜáàâäãåçéèêëíìîïñóòôöõúùûü†°¢£§•¶ß®©™´¨≠ÆØ∞±≤≥¥µ∂∑∏π∫ªºΩæø¿¡¬√ƒ≈∆«»… ÀÃÕŒœ–—“”‘’÷◊ÿŸ⁄€‹›ﬁﬂ‡·‚„‰ÂÊÁËÈÍÎÏÌÓÔÒÚÛÙıˆ˜¯˘˙˚¸˝˛ˇ'

const EXTRA_NAMES: Record<string, string> = {
    Euro: '€',
    quotesinglbase: '‚',
    florin: 'ƒ',
    quotedblbase: '„',
    ellipsis: '…',
    dagger: '†',
    daggerdbl: '‡',
    circumflex: 'ˆ',
    perthousand: '‰',
    Scaron: 'Š',
    guilsinglleft: '‹',
    OE: 'Œ',
    Zcaron: 'Ž',
    quoteleft: '‘',
    quoteright: '’',
    quotedblleft: '“',
    quotedblright: '”',
    bullet: '•',
    endash: '–',
    emdash: '—',
    tilde: '˜',
    trademark: '™',
    scaron: 'š',
    guilsinglright: '›',
    oe: 'œ',
    zcaron: 'ž',
    Ydieresis: 'Ÿ',
    fi: 'ﬁ',
    fl: 'ﬂ',
    ff: 'ﬀ',
    ffi: 'ﬃ',
    ffl: 'ﬄ',
    minus: '−',
    fraction: '⁄',
    quotesingle: "'",
    grave: '`',
    nbspace: ' ',
    middot: '·',
    emspace: ' ',
    enspace: ' ',
    bulletmath: '•',
    openbullet: '◦',
    triagup: '▲',
    square: '■',
    Delta: '∆',
    Omega: 'Ω',
    pi: 'π',
    arrowright: '→',
    checkmark: '✓'
}

function words(list: string): string[] {
    return list.split(' ')
}

/** Glyph name to the text it stands for, covering the names PDF encodings actually use. */
export const NAME_TO_TEXT = new Map<string, string>()

words(ASCII_NAMES).forEach((name, i) => NAME_TO_TEXT.set(name, String.fromCharCode(32 + i)))
words(LATIN1_NAMES).forEach((name, i) => {
    if (!NAME_TO_TEXT.has(name)) NAME_TO_TEXT.set(name, String.fromCharCode(0xa0 + i))
})
Object.keys(EXTRA_NAMES).forEach(name => NAME_TO_TEXT.set(name, EXTRA_NAMES[name] ?? ''))
NAME_TO_TEXT.set('space', ' ')

/** `uni0041`, `u1F600`, and the `Aacute.sc`/`f_i` shapes subsetters emit. */
export function glyphText(name: string): string {
    const known = NAME_TO_TEXT.get(name)
    if (known !== undefined) return known

    const uni = /^uni([0-9A-Fa-f]{4,6})$/.exec(name)
    if (uni) return String.fromCodePoint(parseInt(uni[1] ?? '0', 16))
    const short = /^u([0-9A-Fa-f]{4,6})$/.exec(name)
    if (short) return String.fromCodePoint(parseInt(short[1] ?? '0', 16))

    const base = name.split('.')[0] ?? ''
    if (base !== name && base) return glyphText(base)
    if (base.includes('_')) return base.split('_').map(glyphText).join('')
    return ''
}

/** A base encoding as the text each byte stands for, so `/Differences` is the only step
 *  that has to go through a glyph name at all. */
function build(high: (code: number) => string, standard: boolean): string[] {
    const table = new Array<string>(256).fill('')
    for (let code = 32; code < 127; code += 1) table[code] = String.fromCharCode(code)
    if (standard) {
        table[39] = '’'
        table[96] = '‘'
    }
    for (let code = 128; code < 256; code += 1) table[code] = high(code)
    return table
}

export const WIN_ANSI = build(
    code =>
        code < 160
            ? glyphText(WIN_HIGH[code] ?? '')
            : code === 160
              ? ' '
              : String.fromCharCode(code),
    false
)

export const MAC_ROMAN = build(code => MAC_HIGH[code - 128] ?? '', false)

export const STANDARD = build(() => '', true)

export function baseEncoding(name: string): string[] | null {
    if (name === 'WinAnsiEncoding') return WIN_ANSI
    if (name === 'MacRomanEncoding') return MAC_ROMAN
    if (name === 'StandardEncoding' || name === 'MacExpertEncoding') return STANDARD
    return null
}

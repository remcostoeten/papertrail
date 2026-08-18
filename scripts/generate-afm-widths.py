"""Emit base-14 WinAnsi width tables from the Adobe AFM metrics."""
import re, sys, pathlib

AFM_DIR = pathlib.Path("/usr/lib/python3.14/site-packages/matplotlib/mpl-data/fonts/pdfcorefonts")

# WinAnsiEncoding, PDF spec Annex D. Codes absent here are unassigned.
WINANSI = {
    39: "quotesingle", 96: "grave",
    128: "Euro", 130: "quotesinglbase", 131: "florin", 132: "quotedblbase",
    133: "ellipsis", 134: "dagger", 135: "daggerdbl", 136: "circumflex",
    137: "perthousand", 138: "Scaron", 139: "guilsinglleft", 140: "OE",
    142: "Zcaron", 145: "quoteleft", 146: "quoteright", 147: "quotedblleft",
    148: "quotedblright", 149: "bullet", 150: "endash", 151: "emdash",
    152: "tilde", 153: "trademark", 154: "scaron", 155: "guilsinglright",
    156: "oe", 158: "zcaron", 159: "Ydieresis", 160: "space",
    161: "exclamdown", 162: "cent", 163: "sterling", 164: "currency",
    165: "yen", 166: "brokenbar", 167: "section", 168: "dieresis",
    169: "copyright", 170: "ordfeminine", 171: "guillemotleft", 172: "logicalnot",
    173: "hyphen", 174: "registered", 175: "macron", 176: "degree",
    177: "plusminus", 178: "twosuperior", 179: "threesuperior", 180: "acute",
    181: "mu", 182: "paragraph", 183: "periodcentered", 184: "cedilla",
    185: "onesuperior", 186: "ordmasculine", 187: "guillemotright",
    188: "onequarter", 189: "onehalf", 190: "threequarters", 191: "questiondown",
    192: "Agrave", 193: "Aacute", 194: "Acircumflex", 195: "Atilde",
    196: "Adieresis", 197: "Aring", 198: "AE", 199: "Ccedilla",
    200: "Egrave", 201: "Eacute", 202: "Ecircumflex", 203: "Edieresis",
    204: "Igrave", 205: "Iacute", 206: "Icircumflex", 207: "Idieresis",
    208: "Eth", 209: "Ntilde", 210: "Ograve", 211: "Oacute",
    212: "Ocircumflex", 213: "Otilde", 214: "Odieresis", 215: "multiply",
    216: "Oslash", 217: "Ugrave", 218: "Uacute", 219: "Ucircumflex",
    220: "Udieresis", 221: "Yacute", 222: "Thorn", 223: "germandbls",
    224: "agrave", 225: "aacute", 226: "acircumflex", 227: "atilde",
    228: "adieresis", 229: "aring", 230: "ae", 231: "ccedilla",
    232: "egrave", 233: "eacute", 234: "ecircumflex", 235: "edieresis",
    236: "igrave", 237: "iacute", 238: "icircumflex", 239: "idieresis",
    240: "eth", 241: "ntilde", 242: "ograve", 243: "oacute",
    244: "ocircumflex", 245: "otilde", 246: "odieresis", 247: "divide",
    248: "oslash", 249: "ugrave", 250: "uacute", 251: "ucircumflex",
    252: "udieresis", 253: "yacute", 254: "thorn", 255: "ydieresis",
}

# 32..126 match StandardEncoding glyph names except quotesingle/grave, set above.
ASCII_NAMES = {
    32: "space", 33: "exclam", 34: "quotedbl", 35: "numbersign", 36: "dollar",
    37: "percent", 38: "ampersand", 40: "parenleft", 41: "parenright",
    42: "asterisk", 43: "plus", 44: "comma", 45: "hyphen", 46: "period",
    47: "slash", 58: "colon", 59: "semicolon", 60: "less", 61: "equal",
    62: "greater", 63: "question", 64: "at", 91: "bracketleft",
    92: "backslash", 93: "bracketright", 94: "asciicircum", 95: "underscore",
    123: "braceleft", 124: "bar", 125: "braceright", 126: "asciitilde",
}
DIGITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"]
for i, n in enumerate(DIGITS):
    ASCII_NAMES[48 + i] = n
for c in range(65, 91):
    ASCII_NAMES[c] = chr(c)
for c in range(97, 123):
    ASCII_NAMES[c] = chr(c)
WINANSI.update({k: v for k, v in ASCII_NAMES.items() if k not in WINANSI})

FONTS = [
    ("times0", "Times-Roman"), ("times1", "Times-Bold"),
    ("times2", "Times-Italic"), ("times3", "Times-BoldItalic"),
    ("helv0", "Helvetica"), ("helv1", "Helvetica-Bold"),
    ("helv2", "Helvetica-Oblique"), ("helv3", "Helvetica-BoldOblique"),
]


def widths_by_name(path):
    out = {}
    for line in path.read_text(encoding="latin-1").splitlines():
        m = re.match(r"C\s+(-?\d+)\s*;\s*WX\s+(-?\d+)\s*;\s*N\s+(\S+)\s*;", line)
        if m:
            out[m.group(3)] = int(m.group(2))
    return out


tables = {}
for key, base in FONTS:
    by_name = widths_by_name(AFM_DIR / f"{base}.afm")
    row = [0] * 256
    missing = []
    for code in range(32, 256):
        name = WINANSI.get(code)
        if name is None:
            continue
        if name not in by_name:
            missing.append((code, name))
            continue
        row[code] = by_name[name]
    if missing:
        print(f"!! {base} missing {missing}", file=sys.stderr)
    tables[key] = row

print("/** Adobe AFM advance widths for the base-14 fonts, WinAnsi codes 32-255, 1000 units/em. */")
print("export const AFM_WIDTHS: Record<string, readonly number[]> = {")
for key, _ in FONTS:
    nums = ", ".join(str(n) for n in tables[key][32:256])
    print(f"  {key}: [{nums}],")
print("}")

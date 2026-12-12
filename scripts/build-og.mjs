/**
 * Regenerates the social preview and maskable app icon.
 *
 *   node scripts/build-og.mjs
 *
 * Chrome is a developer-machine dependency of this script only; the checked-in PNGs ship.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const FONTS = join(ROOT, 'src', 'assets', 'fonts')
const BRAND = join(ROOT, 'src', 'assets', 'brand')
const OG_OUT = join(ROOT, 'public', 'og.png')
const OG_NL_OUT = join(ROOT, 'public', 'og-nl.png')
const MASKABLE_OUT = join(ROOT, 'public', 'icon-maskable-512.png')

const CHROME = ['google-chrome-stable', 'google-chrome', 'chromium', 'chrome', 'brave']

const CARD_EN = {
    title: 'Build a résumé<br>worth reading.',
    tagline: 'Local-first editing. Precise PDF export.'
}
const CARD_NL = {
    title: 'Maak een cv dat<br>gelezen wordt.',
    tagline: 'Gratis, zonder account, met echte pdf-export.'
}

function fontFace(family, weight, file) {
    const data = readFileSync(join(FONTS, file)).toString('base64')
    return `@font-face{font-family:'${family}';font-weight:${weight};font-style:normal;src:url(data:font/woff;base64,${data}) format('woff')}`
}

function brandImage(file) {
    return `data:image/png;base64,${readFileSync(join(BRAND, file)).toString('base64')}`
}

function card(copy) {
    const faces = [
        fontFace('Public Sans', 400, 'public-sans-regular.woff'),
        fontFace('Public Sans', 700, 'public-sans-bold.woff'),
        fontFace('Fraunces', 700, 'fraunces-bold.woff')
    ].join('')
    const lines = [92, 74, 60, 84, 46, 70, 88, 52, 66, 80, 44]
        .map(width => `<i style="width:${width}%"></i>`)
        .join('')
    return `<!doctype html>
<html><head><meta charset="utf-8"><style>
${faces}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;display:flex;overflow:hidden;background:#050505;color:#ededed;
  font-family:'Public Sans',system-ui,sans-serif;-webkit-font-smoothing:antialiased;position:relative}
body::before{content:'';position:absolute;inset:auto auto -320px -220px;width:760px;height:760px;border-radius:50%;
  background:radial-gradient(closest-side,rgba(255,92,64,.28),rgba(255,40,120,.12) 55%,transparent 72%)}
.copy{flex:1;padding:84px 0 84px 84px;display:flex;flex-direction:column;justify-content:center;gap:28px;position:relative}
.mark{display:flex;align-items:center;gap:14px;font-size:30px;font-weight:700;letter-spacing:-.02em;color:#fff}
.mark img{width:44px;height:44px}
h1{font-family:'Fraunces',Georgia,serif;font-weight:700;font-size:72px;line-height:1.02;letter-spacing:-.025em;color:#fff;white-space:nowrap}
p{font-size:28px;line-height:1.45;color:#a1a1a1;max-width:20ch}
.rule{width:96px;height:6px;border-radius:3px;background:linear-gradient(90deg,#ff7a1a,#ff2d7a)}
.stage{width:470px;position:relative}
.sheet{position:absolute;top:74px;left:26px;width:400px;height:566px;background:#fff;border:1px solid #eaeaea;
  border-radius:4px;box-shadow:0 2px 4px rgba(0,0,0,.4),0 24px 60px rgba(0,0,0,.6);
  transform:rotate(4deg);padding:46px 42px;display:flex;flex-direction:column;gap:13px}
.name{width:58%;height:20px;background:#171717;border-radius:2px}
.title{width:40%;height:11px;background:#a1a1a1;border-radius:2px;margin-bottom:14px}
.head{width:30%;height:11px;background:#171717;border-radius:2px;margin-top:16px}
.sheet i{display:block;height:8px;background:#eaeaea;border-radius:2px}
</style></head>
<body>
  <div class="copy">
    <div class="mark"><img src="${brandImage('mark.png')}" alt="">Papertrail</div>
    <h1>${copy.title}</h1>
    <div class="rule"></div>
    <p>${copy.tagline}</p>
  </div>
  <div class="stage">
    <div class="sheet">
      <div class="name"></div>
      <div class="title"></div>
      ${lines}
      <div class="head"></div>
      ${lines}
    </div>
  </div>
</body></html>`
}

function maskableIcon() {
    return `<!doctype html>
<html><head><meta charset="utf-8"><style>
*{margin:0;box-sizing:border-box}
body{width:512px;height:512px;display:grid;place-items:center;overflow:hidden;background:#100613;position:relative}
body::before{content:'';position:absolute;inset:-25%;background:
  radial-gradient(circle at 14% 18%,rgba(255,126,24,.36),transparent 36%),
  radial-gradient(circle at 88% 82%,rgba(255,31,148,.38),transparent 38%)}
img{width:300px;height:300px;object-fit:contain;position:relative;filter:drop-shadow(0 20px 38px rgba(0,0,0,.38))}
</style></head><body><img src="${brandImage('mark.png')}" alt=""></body></html>`
}

function chrome() {
    for (const binary of CHROME) {
        try {
            execFileSync('which', [binary], { stdio: 'ignore' })
            return binary
        } catch {
            continue
        }
    }
    throw new Error(`No Chrome found. Tried: ${CHROME.join(', ')}`)
}

function screenshot(binary, work, html, output, width, height) {
    const page = join(work, `${width}x${height}-${output.split('/').at(-1)}.html`)
    writeFileSync(page, html)
    mkdirSync(dirname(output), { recursive: true })
    execFileSync(
        binary,
        [
            '--headless',
            '--disable-gpu',
            '--hide-scrollbars',
            '--force-device-scale-factor=1',
            `--window-size=${width},${height}`,
            `--user-data-dir=${join(work, `profile-${width}x${height}`)}`,
            `--screenshot=${output}`,
            `file://${page}`
        ],
        { stdio: 'ignore' }
    )
}

const work = mkdtempSync(join(tmpdir(), 'papertrail-og-'))
try {
    const binary = chrome()
    screenshot(binary, work, card(CARD_EN), OG_OUT, 1200, 630)
    screenshot(binary, work, card(CARD_NL), OG_NL_OUT, 1200, 630)
    screenshot(binary, work, maskableIcon(), MASKABLE_OUT, 512, 512)
    console.log(`wrote ${OG_OUT}`)
    console.log(`wrote ${OG_NL_OUT}`)
    console.log(`wrote ${MASKABLE_OUT}`)
} finally {
    rmSync(work, { recursive: true, force: true })
}

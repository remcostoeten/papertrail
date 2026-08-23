/**
 * Regenerates the README screenshots and GIFs in docs/media/ from the running dev server.
 *
 *   pnpm dev            (in another terminal)
 *   node scripts/build-shots.mjs
 *
 * Chrome and ffmpeg are developer-machine dependencies of this script only; the checked-in
 * media ships. Drives headless Chrome over the DevTools protocol with no npm dependency, seeds
 * the library through the dev server's own modules so every capture starts from the same state,
 * and serves the share viewer a snapshot from memory so no Worker or account is needed.
 */
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'docs', 'media')
const ORIGIN = process.env.SHOTS_ORIGIN ?? 'http://localhost:5173'
const CHROME = ['google-chrome-stable', 'google-chrome', 'chromium', 'chrome']
const PORT = 9333
const WIDTH = 1440
const HEIGHT = 900
const SHARE_TOKEN = 'readme0demo0token00000'

function pickChrome() {
  for (const candidate of CHROME) {
    try {
      execFileSync('which', [candidate], { stdio: 'ignore' })
      return candidate
    } catch {
      continue
    }
  }
  throw new Error(`No Chrome found; tried ${CHROME.join(', ')}`)
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

async function waitForDevTools() {
  for (let i = 0; i < 50; i++) {
    try {
      const response = await fetch(`http://127.0.0.1:${PORT}/json/version`)
      return (await response.json()).webSocketDebuggerUrl
    } catch {
      await sleep(100)
    }
  }
  throw new Error('Chrome did not expose DevTools in time')
}

class Cdp {
  constructor(ws) {
    this.ws = ws
    this.seq = 0
    this.pending = new Map()
    this.listeners = new Map()
    ws.addEventListener('message', event => {
      const message = JSON.parse(event.data)
      if (message.id !== undefined) {
        const waiter = this.pending.get(message.id)
        this.pending.delete(message.id)
        if (message.error) waiter.reject(new Error(message.error.message))
        else waiter.resolve(message.result)
        return
      }
      for (const listener of this.listeners.get(message.method) ?? []) listener(message.params)
    })
  }

  send(method, params = {}, sessionId) {
    const id = ++this.seq
    this.ws.send(JSON.stringify({ id, method, params, sessionId }))
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }))
  }

  on(method, listener) {
    const list = this.listeners.get(method) ?? []
    list.push(listener)
    this.listeners.set(method, list)
    return () =>
      this.listeners.set(
        method,
        list.filter(item => item !== listener),
      )
  }

  once(method, predicate = () => true) {
    return new Promise(resolve => {
      const off = this.on(method, params => {
        if (!predicate(params)) return
        off()
        resolve(params)
      })
    })
  }
}

class Page {
  constructor(cdp, sessionId) {
    this.cdp = cdp
    this.sessionId = sessionId
  }

  send(method, params) {
    return this.cdp.send(method, params, this.sessionId)
  }

  async setup({ dark = true, scale = 2 } = {}) {
    await this.send('Page.enable')
    await this.send('Runtime.enable')
    await this.send('Emulation.setDeviceMetricsOverride', {
      width: WIDTH,
      height: HEIGHT,
      deviceScaleFactor: scale,
      mobile: false,
    })
    await this.theme(dark)
  }

  theme(dark) {
    return this.send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }],
    })
  }

  async goto(path) {
    const loaded = this.cdp.once('Page.loadEventFired')
    await this.send('Page.navigate', { url: `${ORIGIN}${path}` })
    await loaded
    await this.eval('document.fonts.ready')
    await sleep(900)
  }

  async eval(expression) {
    const { result, exceptionDetails } = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })
    if (exceptionDetails) {
      throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
    }
    return result.value
  }

  async rect(selector) {
    return this.eval(`(() => {
      const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect()
      return { x: r.x, y: r.y, width: r.width, height: r.height }
    })()`)
  }

  async shot(file, { selector, clip, pad = 0, scale = 2 } = {}) {
    const params = { format: 'png', captureBeyondViewport: false }
    if (clip) params.clip = { ...clip, scale }
    if (selector) {
      const r = await this.rect(selector)
      params.clip = {
        x: r.x - pad,
        y: r.y - pad,
        width: r.width + pad * 2,
        height: r.height + pad * 2,
        scale,
      }
    }
    const { data } = await this.send('Page.captureScreenshot', params)
    writeFileSync(join(OUT, file), Buffer.from(data, 'base64'))
    console.log(`wrote docs/media/${file}`)
  }

  async frame() {
    const { data } = await this.send('Page.captureScreenshot', { format: 'jpeg', quality: 85 })
    return Buffer.from(data, 'base64')
  }

  async click(selector) {
    const r = await this.rect(selector)
    await this.clickAt(r.x + r.width / 2, r.y + r.height / 2)
  }

  async clickAt(x, y, clickCount = 1) {
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
    for (let n = 1; n <= clickCount; n++) {
      await this.send('Input.dispatchMouseEvent', {
        type: 'mousePressed',
        x,
        y,
        button: 'left',
        clickCount: n,
      })
      await this.send('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        x,
        y,
        button: 'left',
        clickCount: n,
      })
    }
  }

  async key(key, { code, text, modifiers = 0, windowsVirtualKeyCode } = {}) {
    const base = { key, code, modifiers, windowsVirtualKeyCode, text }
    await this.send('Input.dispatchKeyEvent', { ...base, type: text ? 'keyDown' : 'rawKeyDown' })
    await this.send('Input.dispatchKeyEvent', { ...base, type: 'keyUp' })
  }

  async type(text, delay = 55) {
    for (const char of text) {
      await this.send('Input.insertText', { text: char })
      await sleep(delay)
    }
  }
}

/**
 * Build the seed library in the page itself so it is the app's own sample data, then reload.
 * `which` picks the current draft; `patch` mutates the library before it is stored.
 */
async function seed(page, { which = 'default', template, patchSource = '' } = {}) {
  await page.goto('/')
  await page.eval(`(async () => {
    const { SAMPLES } = await import('/src/core/samples.ts')
    const { defaultResume } = await import('/src/core/state.ts')
    const { LIB_KEY, TOUR_KEY } = await import('/src/core/constants.ts')
    const { uid } = await import('/src/shared/uid.ts')
    const now = Date.now()
    const drafts = [
      { id: 'default', name: 'My resume', updated: now - 3600e3, data: defaultResume() },
      ...SAMPLES.map((sample, i) => ({
        id: sample.key,
        name: sample.label.replace('Example — ', ''),
        updated: now - (i + 2) * 86400e3,
        data: sample.build(),
      })),
    ]
    const library = { drafts, currentId: ${JSON.stringify(which)} }
    const current = drafts.find(d => d.id === library.currentId)
    ${template ? `current.data.settings.template = ${JSON.stringify(template)}` : ''}
    const patch = ${patchSource || 'null'}
    if (patch) patch(library, current, uid)
    localStorage.setItem(LIB_KEY, JSON.stringify(library))
    localStorage.setItem(TOUR_KEY, 'done')
  })()`)
  await page.goto('/')
}

async function captureStills(page) {
  await seed(page)
  await page.shot('editor-dark.png')
  await page.theme(false)
  await sleep(400)
  await page.shot('editor-light.png')
  await page.theme(true)

  await page.click('#customizeBtn')
  await sleep(600)
  await page.shot('customize.png')

  await seed(page, { which: 'designer' })
  await page.click('#libraryBtn')
  await sleep(1200)
  await page.shot('drafts.png', { clip: { x: 0, y: 0, width: WIDTH, height: 600 } })

  await seed(page, {
    which: 'default',
    patchSource: `(library, current, uid) => {
      const base = current
      const variant = {
        ...structuredClone(base),
        id: 'tailored',
        name: 'My resume — Nova Labs',
        baseId: base.id,
        target: 'Nova Labs — Staff Frontend Engineer',
        updated: Date.now(),
        application: {
          company: 'Nova Labs',
          role: 'Staff Frontend Engineer',
          url: 'https://novalabs.example/jobs/staff-frontend',
          stage: 'applied',
          appliedAt: '2026-08-18',
          notes: 'Referred by Priya. Take-home due Friday.',
        },
        jobText: [
          'Staff Frontend Engineer — Nova Labs (Amsterdam, hybrid)',
          'We are looking for a staff frontend engineer to own the architecture of our customer dashboard.',
          'You will lead design-system work in TypeScript and React, drive performance and accessibility',
          'across the product, mentor engineers and partner with product and design.',
          'Requirements: 6+ years building web applications, deep TypeScript and React experience,',
          'strong grasp of accessibility (WCAG), performance profiling, testing (Vitest, Playwright),',
          'GraphQL, CI/CD, and experience with Node.js services. Nice to have: Rust, WebGL, design systems.',
        ].join('\\n'),
      }
      variant.data.sections
        .filter(s => s.type === 'experience')
        .forEach(s => { if (s.entries[1]) s.entries[1].visible = false })
      library.drafts.unshift(variant)
      library.currentId = 'tailored'
    }`,
  })
  await page.click('#tailorBtn')
  await sleep(1500)
  await page.eval(`document.getElementById('tailorDrawer').scrollTo({ top: 640 })`)
  await sleep(400)
  await page.shot('tailor.png')
}

async function captureTemplates(page) {
  const TEMPLATES = ['classic', 'split', 'ledger', 'latex', 'compact', 'plain']
  const labels = {
    classic: 'Classic',
    split: 'Sidebar',
    ledger: 'Ledger',
    latex: 'LaTeX',
    compact: 'Compact',
    plain: 'Plain (ATS)',
  }
  const tiles = []
  for (const template of TEMPLATES) {
    await seed(page, { which: 'default', template })
    await sleep(400)
    const r = await page.rect('#sheet')
    const { data } = await page.send('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: true,
      clip: {
        x: r.x,
        y: r.y,
        width: r.width,
        height: Math.min(r.height, r.width * 1.4142),
        scale: 1.5,
      },
    })
    tiles.push({ label: labels[template], data })
  }
  const html = `<!doctype html><meta charset="utf-8"><style>
    *{margin:0;box-sizing:border-box}
    body{width:1800px;background:#0a0a0a;padding:48px;display:grid;grid-template-columns:repeat(3,1fr);gap:44px 36px;
      font-family:'Public Sans',system-ui,sans-serif;color:#ededed}
    figure{display:flex;flex-direction:column;gap:16px;align-items:center}
    img{width:100%;border-radius:4px;box-shadow:0 1px 2px rgba(0,0,0,.6),0 24px 48px rgba(0,0,0,.55)}
    figcaption{font-size:26px;font-weight:600;letter-spacing:-.01em}
  </style><body>${tiles
    .map(
      t =>
        `<figure><img src="data:image/png;base64,${t.data}"><figcaption>${t.label}</figcaption></figure>`,
    )
    .join('')}</body>`
  const file = join(mkdtempSync(join(tmpdir(), 'papertrail-shots-')), 'templates.html')
  writeFileSync(file, html)
  const loaded = page.cdp.once('Page.loadEventFired')
  await page.send('Page.navigate', { url: `file://${file}` })
  await loaded
  await sleep(300)
  const height = await page.eval('document.body.scrollHeight')
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 1800,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await sleep(200)
  const { data } = await page.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(OUT, 'templates.png'), Buffer.from(data, 'base64'))
  console.log('wrote docs/media/templates.png')
  rmSync(dirname(file), { recursive: true, force: true })
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: WIDTH,
    height: HEIGHT,
    deviceScaleFactor: 2,
    mobile: false,
  })
}

async function captureShare(page) {
  await page.send('Fetch.enable', {
    patterns: [{ urlPattern: '*/api/shared/*', requestStage: 'Request' }],
  })
  const snapshot = await (async () => {
    await page.goto('/')
    return page.eval(`(async () => {
      const { SAMPLES } = await import('/src/core/samples.ts')
      const sample = SAMPLES.find(s => s.key === 'designer')
      return JSON.stringify({ name: sample.label.replace('Example — ', ''), updated: Date.now() - 5 * 86400e3, data: sample.build() })
    })()`)
  })()
  page.cdp.on('Fetch.requestPaused', params => {
    const isEvent = params.request.method === 'POST'
    page.send('Fetch.fulfillRequest', {
      requestId: params.requestId,
      responseCode: isEvent ? 204 : 200,
      responseHeaders: [{ name: 'content-type', value: 'application/json' }],
      body: isEvent ? '' : Buffer.from(snapshot).toString('base64'),
    })
  })
  await page.goto(`/s/${SHARE_TOKEN}`)
  await sleep(800)
  await page.shot('share.png')
  await page.send('Fetch.disable')
}

async function centreOf(page, selector) {
  const r = await page.rect(selector)
  return [r.x + r.width / 2, r.y + r.height / 2]
}

async function recordGif(page, name, steps) {
  const dir = mkdtempSync(join(tmpdir(), `papertrail-gif-${name}-`))
  const frames = []
  let recording = true
  const started = performance.now()
  const capture = (async () => {
    let n = 0
    while (recording) {
      const at = performance.now() - started
      const data = await page.frame()
      const file = join(dir, `f${String(n++).padStart(4, '0')}.jpg`)
      writeFileSync(file, data)
      frames.push({ file, at })
      await sleep(40)
    }
  })()
  await steps()
  recording = false
  await capture
  const list = frames
    .map((frame, i) => {
      const next = frames[i + 1]
      const duration = ((next ? next.at : frame.at + 600) - frame.at) / 1000
      return `file '${frame.file}'\nduration ${duration.toFixed(3)}`
    })
    .join('\n')
  const listFile = join(dir, 'frames.txt')
  writeFileSync(listFile, `${list}\nfile '${frames[frames.length - 1].file}'\n`)
  const filters =
    'fps=12,scale=1200:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle'
  execFileSync('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    listFile,
    '-vf',
    filters,
    '-loop',
    '0',
    join(OUT, `${name}.gif`),
  ])
  execFileSync('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    listFile,
    '-vf',
    'fps=24,scale=1440:-2:flags=lanczos,format=yuv420p',
    '-c:v',
    'libx264',
    '-crf',
    '23',
    '-movflags',
    '+faststart',
    join(OUT, `${name}.mp4`),
  ])
  rmSync(dir, { recursive: true, force: true })
  console.log(`wrote docs/media/${name}.gif and .mp4 (${frames.length} frames)`)
}

async function captureGifs(page) {
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: WIDTH,
    height: HEIGHT,
    deviceScaleFactor: 1,
    mobile: false,
  })

  await seed(page, { which: 'default', template: 'classic' })
  await page.click('#customizeBtn')
  await sleep(500)
  await recordGif(page, 'templates', async () => {
    await sleep(700)
    for (const label of ['Sidebar', 'Ledger', 'LaTeX', 'Compact', 'Plain (ATS)', 'Classic']) {
      const r = await page.eval(`(() => {
        const b = [...document.querySelectorAll('#tplGrid .tpl-option')]
          .find(b => b.querySelector('span')?.textContent === ${JSON.stringify(label)})
        const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
      })()`)
      await page.clickAt(r.x, r.y)
      await sleep(1100)
    }
    await sleep(500)
  })

  await seed(page, { which: 'default' })
  await recordGif(page, 'library', async () => {
    await sleep(600)
    await page.click('#libraryBtn')
    await sleep(1600)
    await page.clickAt(...(await centreOf(page, 'button[data-mode="list"]')))
    await sleep(1400)
    await page.clickAt(...(await centreOf(page, 'button[data-mode="grid"]')))
    await sleep(1400)
    await page.clickAt(...(await centreOf(page, '.draft-card[data-id="designer"] .draft-open')))
    await sleep(1800)
  })

  await seed(page, { which: 'default' })
  await recordGif(page, 'inline-edit', async () => {
    await sleep(700)
    const title = await page.eval(`(() => {
      const nodes = [...document.querySelectorAll('#sheet .r-edit')]
      const n = nodes.find(n => n.textContent.trim() === 'Frontend Developer')
      const r = n.getBoundingClientRect(); return { x: r.x + 8, y: r.y + r.height / 2 }
    })()`)
    await page.clickAt(title.x, title.y, 2)
    await sleep(500)
    await page.key('a', { code: 'KeyA', modifiers: 2, windowsVirtualKeyCode: 65 })
    await sleep(250)
    await page.type('Staff Frontend Engineer', 60)
    await sleep(600)
    await page.key('Enter', { code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' })
    await sleep(900)
    const name = await page.eval(`(() => {
      const nodes = [...document.querySelectorAll('#sheet .r-edit')]
      const n = nodes.find(n => n.textContent.trim() === 'Sam de Vries')
      const r = n.getBoundingClientRect(); return { x: r.x + 8, y: r.y + r.height / 2 }
    })()`)
    await page.clickAt(name.x, name.y, 2)
    await sleep(500)
    await page.key('a', { code: 'KeyA', modifiers: 2, windowsVirtualKeyCode: 65 })
    await sleep(250)
    await page.type('Sam de Vries-Okafor', 60)
    await sleep(600)
    await page.key('Enter', { code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' })
    await sleep(1200)
  })
}

async function main() {
  mkdirSync(OUT, { recursive: true })
  const chrome = pickChrome()
  const profile = mkdtempSync(join(tmpdir(), 'papertrail-chrome-'))
  const proc = spawn(
    chrome,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      `--remote-debugging-port=${PORT}`,
      `--user-data-dir=${profile}`,
      `--window-size=${WIDTH},${HEIGHT}`,
      'about:blank',
    ],
    { stdio: 'ignore' },
  )
  try {
    const wsUrl = await waitForDevTools()
    const ws = new WebSocket(wsUrl)
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve)
      ws.addEventListener('error', reject)
    })
    const cdp = new Cdp(ws)
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' })
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true })
    const page = new Page(cdp, sessionId)
    await page.setup()

    const only = process.argv[2]
    if (!only || only === 'stills') await captureStills(page)
    if (!only || only === 'templates') await captureTemplates(page)
    if (!only || only === 'share') await captureShare(page)
    if (!only || only === 'gifs') await captureGifs(page)
    ws.close()
  } finally {
    const exited = new Promise(resolve => proc.once('exit', resolve))
    proc.kill()
    await exited
    rmSync(profile, { recursive: true, force: true })
  }
}

main().catch(error => {
  console.error(error)
  process.exit(1)
})

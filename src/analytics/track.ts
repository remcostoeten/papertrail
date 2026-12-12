import { type AnalyticsPage, type ProductEvent } from './events'
import type { Analytics, BeforeSend, Props } from '@spoar/sdk'

type Config = { project: string; key: string; endpoint: string }

export type PrivacyControls = {
    isOptedOut: () => boolean
    optIn: () => void
    optOut: () => void
}

/** Folded at build time, which is what keeps the SDK out of the portable bundle entirely. */
const PORTABLE = import.meta.env.MODE === 'singlefile'

/**
 * A share token is a capability: anyone holding `/s/<token>` can read that resume. The SDK
 * reports `location.pathname`, which would file every token into the analytics database in
 * plain text. The share viewer reports as `/s` and nothing finer.
 */
const PATHS: Record<AnalyticsPage, string | undefined> = {
    landing: undefined,
    editor: undefined,
    share: '/s',
    legal: undefined
}

let ready: Promise<Analytics | null> | null = null
let client: Analytics | null = null
let pending: [ProductEvent, Props][] = []

/** Read here rather than by the SDK: Vite only replaces `import.meta.env` in the app's own modules. */
function readConfig(): Config | null {
    const raw = import.meta.env.VITE_RA_CONFIG
    if (!raw) return null
    try {
        const parsed = JSON.parse(raw) as Partial<Config>
        if (!parsed.project || !parsed.key || !parsed.endpoint) return null
        return { project: parsed.project, key: parsed.key, endpoint: parsed.endpoint }
    } catch {
        return null
    }
}

/** The title carries the resume's name on the share page and in the editor, so no page sends one. */
function scrub(path: string | undefined): BeforeSend {
    return event => {
        const { title: _title, ...page } = event.page
        if (path) page.path = path
        return { ...event, page }
    }
}

async function begin(config: Config, page: AnalyticsPage): Promise<Analytics> {
    const [{ createAnalytics }, plugins] = await Promise.all([
        import('@spoar/sdk'),
        import('@spoar/sdk/plugins')
    ])
    const analytics = createAnalytics({
        ...config,
        pageviews: false,
        beforeSend: scrub(PATHS[page]),
        plugins: [
            plugins.botSignals(),
            plugins.engagement(),
            plugins.errors(),
            plugins.ignoreSelf(),
            plugins.outboundLinks(),
            plugins.scrollDepth(),
            plugins.speedInsights()
        ]
    })
    analytics.page()
    for (const [event, props] of pending) analytics.track(event, props)
    pending = []
    client = analytics
    return analytics
}

/**
 * Begins reporting for one page: a pageview, then web vitals, scroll depth, time on page,
 * uncaught errors and outbound clicks for as long as it is open. Call once per entry point.
 *
 * The SDK is fetched dynamically so it stays off the static graph — the portable build then
 * carries none of it, and the editor boots without waiting on a tracker. Events raised
 * before it lands are held and flushed, so an export in the first moments still counts.
 * Without `VITE_RA_CONFIG`, as in `pnpm dev`, nothing is loaded or sent.
 */
export function startAnalytics(page: AnalyticsPage): void {
    /* Deliberately not folded into readConfig(): as a literal `if (true) return` here it
       lets rollup drop the import() below, which is what keeps the SDK out of the file. */
    if (PORTABLE) return
    const config = readConfig()
    if (!config) return

    ready = begin(config, page).catch(() => {
        pending = []
        return null
    })
}

/**
 * Records that something happened, never what it contained. `props` carries counts, format
 * names and template keys — passing any part of a resume through here would put a user's
 * document on a server they never opted into.
 */
export function track(event: ProductEvent, props: Props = {}): void {
    if (!ready) return
    if (!client) {
        pending.push([event, props])
        return
    }
    client.track(event, props)
}

/** Sends whatever is queued now instead of at the next batch; tests wait on this. */
export async function flushAnalytics(): Promise<void> {
    const analytics = await ready
    if (analytics) await analytics.flush()
}

/**
 * The switch on the privacy page. Opting out also forgets the stored visitor id, which is what
 * the page promises; it resolves to null where nothing is configured, and the switch stays off.
 */
export async function privacyControls(): Promise<PrivacyControls | null> {
    const analytics = await ready
    if (!analytics) return null
    return {
        isOptedOut: analytics.isOptedOut,
        optIn: analytics.optIn,
        optOut: () => {
            analytics.optOut()
            analytics.reset()
        }
    }
}

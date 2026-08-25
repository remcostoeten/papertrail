import { type AnalyticsPage, type ProductEvent } from './events'
import type * as AnalyticsSdk from '@remcostoeten/analytics/browser'
import type { AnalyticsOptions, TrackMeta } from '@remcostoeten/analytics/browser'

type Sdk = typeof AnalyticsSdk

const PROJECT_ID = 'papertrail'

const INGEST_URL = import.meta.env.VITE_ANALYTICS_URL ?? 'https://ingestion.remcostoeten.nl'

const DEBUG = import.meta.env.VITE_ANALYTICS_DEBUG === '1'

/** Folded at build time, which is what keeps the SDK out of the portable bundle entirely. */
const PORTABLE = import.meta.env.MODE === 'singlefile'

/**
 * A share token is a capability: anyone holding `/s/<token>` can read that resume. The SDK
 * defaults `path` to `location.pathname`, which would file every token into the analytics
 * database in plain text. The share viewer reports as `/s` and nothing finer.
 */
const PATHS: Record<AnalyticsPage, string | undefined> = {
    landing: undefined,
    editor: undefined,
    share: '/s',
    legal: undefined
}

let sdk: Sdk | null = null
let options: AnalyticsOptions | null = null
let pending: [ProductEvent, TrackMeta | undefined][] = []

/**
 * Hosted pages only. The portable single-file build is opened straight off disk with no
 * server to reach, and a dev server's traffic is noise, so both resolve to a no-op rather
 * than to requests that fail. `VITE_ANALYTICS_DEBUG=1` reports from a dev build too.
 */
function shouldTrack(): boolean {
    if (import.meta.env.DEV && !DEBUG) return false
    return /^https?:\/\//.test(INGEST_URL)
}

function begin(module: Sdk, current: AnalyticsOptions, page: AnalyticsPage): void {
    sdk = module
    module.trackPageView({ page }, current)
    module.observePerformance(current)
    module.observeScroll(current)
    module.observeTimeOnPage(current)
    module.observeErrors(current)
    module.observeOutboundLinks(current)

    for (const [event, meta] of pending) module.trackEvent(event, meta, current)
    pending = []
}

/**
 * Begins reporting for one page: a pageview, then web vitals, scroll depth, time on page,
 * uncaught errors and outbound clicks for as long as it is open. Call once per entry point.
 *
 * The SDK is fetched dynamically so it stays off the static graph — the portable build then
 * carries none of it, and the editor boots without waiting on a tracker. Events raised
 * before it lands are held and flushed, so an export in the first moments still counts.
 */
export function startAnalytics(page: AnalyticsPage): void {
    /* Deliberately not folded into shouldTrack(): as a literal `if (true) return` here it
       lets rollup drop the import() below, which is what keeps the SDK out of the file. */
    if (PORTABLE) return
    if (!shouldTrack()) return

    const current: AnalyticsOptions = {
        projectId: PROJECT_ID,
        ingestUrl: INGEST_URL,
        debug: DEBUG,
        path: PATHS[page]
    }
    options = current

    void import('@remcostoeten/analytics/browser')
        .then(module => begin(module, current, page))
        .catch(() => {
            options = null
            pending = []
        })
}

/**
 * Records that something happened, never what it contained. `meta` carries counts, format
 * names and template keys — passing any part of a resume through here would put a user's
 * document on a server they never opted into.
 */
export function track(event: ProductEvent, meta?: TrackMeta): void {
    if (!options) return
    if (!sdk) {
        pending.push([event, meta])
        return
    }
    sdk.trackEvent(event, meta, options)
}

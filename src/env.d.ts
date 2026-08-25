/**
 * Vite's own `ImportMetaEnv` falls back to `Record<string, any>`, so a typo in an env name
 * would type-check and read as `undefined` at runtime. Declaring the ones this app reads
 * gives them real types.
 */
interface ImportMetaEnv {
    /** Base URL of the analytics ingestion service; the SDK posts to `{url}/e`. */
    readonly VITE_ANALYTICS_URL?: string
    /** `'1'` reports from a dev build too, and logs every event to the console. */
    readonly VITE_ANALYTICS_DEBUG?: string
}

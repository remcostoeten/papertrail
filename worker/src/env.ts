export type Env = {
    APP_ORIGIN: string
    ASSETS: Fetcher
    DB: D1Database
    EMAIL_FROM?: string
    GITHUB_CLIENT_ID?: string
    GITHUB_CLIENT_SECRET?: string
    GOOGLE_CLIENT_ID?: string
    GOOGLE_CLIENT_SECRET?: string
    /** The analytics project's secret key; `/_ra` forwards browser events with it. */
    RA_SECRET?: string
    /**
     * Hostnames the Worker answers on but does not serve, comma-separated: every request to one
     * is 301'd to `APP_ORIGIN`, path and query intact. Deliberately direction-neutral — it holds
     * whichever of the attached domains are not canonical, so changing which domain is primary is
     * a swap of this and `APP_ORIGIN` rather than a code change. Production needs
     * `run_worker_first` for the redirect to fire on static paths, which the assets binding would
     * otherwise answer without ever invoking the Worker.
     */
    REDIRECT_HOST?: string
    RESEND_API_KEY?: string
    SHARED_RATE_LIMIT: RateLimit
}

export type OAuthProvider = 'google' | 'github'

/** `email` is the magic link: no authorize URL, no client, but an identity row like any other. */
export type Provider = OAuthProvider | 'email'

/**
 * What a provider tells us about the person, once its own checks have passed. `name` is absent
 * when the provider has none to give — a magic link proves an address and nothing else — and
 * absent must never overwrite a name some other provider already supplied.
 */
export type Profile = {
    email: string
    name?: string
    picture?: string
    subject: string
}

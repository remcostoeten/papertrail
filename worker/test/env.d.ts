import type { D1Migration } from 'cloudflare:test'
import type { Env as WorkerEnv } from '../src/index'

// `cloudflare:test` types its `env` as `Cloudflare.Env`, so the Worker's own bindings have to be
// merged into that interface rather than into the pool's older `ProvidedEnv`.
declare global {
    namespace Cloudflare {
        interface Env extends WorkerEnv {
            TEST_MIGRATIONS: D1Migration[]
        }
    }
}

export {}

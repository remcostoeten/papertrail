import { fileURLToPath } from 'node:url'
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-pool-workers'
import { defineConfig } from 'vitest/config'

const root = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig(async () => {
    const migrations = await readD1Migrations(
        fileURLToPath(new URL('./migrations', import.meta.url))
    )
    return {
        root,
        plugins: [
            cloudflareTest({
                wrangler: { configPath: './wrangler.jsonc' },
                miniflare: {
                    // Pinned rather than read from .dev.vars, so which providers are on offer is the
                    // same here as in CI.
                    bindings: {
                        TEST_MIGRATIONS: migrations,
                        GITHUB_CLIENT_ID: 'github-test-id',
                        GITHUB_CLIENT_SECRET: 'github-test-secret',
                        GOOGLE_CLIENT_ID: 'google-test-id',
                        GOOGLE_CLIENT_SECRET: 'google-test-secret',
                        EMAIL_FROM: 'Papertrail <no-reply@example.com>',
                        RESEND_API_KEY: 'resend-test-key',
                        RA_SECRET: 'sk_test'
                    }
                }
            })
        ],
        test: {
            include: ['test/**/*.test.ts'],
            setupFiles: ['./test/apply-migrations.ts']
        }
    }
})

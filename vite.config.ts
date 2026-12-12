import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, type Plugin } from 'vite-plus'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { type BundleFiles, serviceWorkerSource } from './src/pwa/precache'

/** Reads the working tree at build time; a tarball with no `.git` still has to build. */
function git(args: string[]): string {
    try {
        return execFileSync('git', args, {
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'ignore']
        }).trim()
    } catch {
        return ''
    }
}

function buildInfo(): Record<string, string> {
    const pkg = JSON.parse(
        readFileSync(fileURLToPath(new URL('./package.json', import.meta.url)), 'utf8')
    ) as { version: string }
    return {
        __APP_VERSION__: JSON.stringify(pkg.version),
        __APP_COMMIT__: JSON.stringify(git(['rev-parse', '--short', 'HEAD'])),
        __APP_COMMIT_DATE__: JSON.stringify(git(['log', '-1', '--format=%cs'])),
        __APP_COMMIT_SUBJECT__: JSON.stringify(git(['log', '-1', '--format=%s']))
    }
}

/**
 * In production the Worker's assets binding serves `app.html` at /app and the legal pages at
 * /privacy and /terms, and the Worker itself routes /s/<token> to `share.html`; in dev this
 * plugin stands in for all of them.
 */
function pageRoutes(): Plugin {
    const extensionless = ['app', 'privacy', 'terms', 'changelog', 'features', 'guide']
    return {
        name: 'papertrail-page-routes',
        configureServer(server) {
            server.middlewares.use((req, _res, next) => {
                if (!req.url) return next()
                if (/^\/s\/[^/?]*\/?(\?.*)?$/.test(req.url)) req.url = '/share.html'
                else if (/^\/nl\/?(\?.*)?$/.test(req.url))
                    req.url = req.url.replace(/^\/nl\/?/, '/')
                else {
                    req.url = req.url.replace(/^\/nl\//, '/')
                    for (const name of extensionless) {
                        const route = new RegExp(`^/${name}/?(\\?.*)?$`)
                        if (!route.test(req.url)) continue
                        req.url = req.url.replace(new RegExp(`^/${name}/?`), `/${name}.html`)
                        break
                    }
                }
                next()
            })
        }
    }
}

/** The portable build is documented as `dist-single/index.html`; the editor's source is `app.html`. */
function portableIndex(): Plugin {
    return {
        name: 'papertrail-portable-index',
        enforce: 'post',
        generateBundle(_options, bundle) {
            const page = bundle['app.html']
            if (!page || page.type !== 'asset') return
            delete bundle['app.html']
            this.emitFile({ type: 'asset', fileName: 'index.html', source: page.source })
        }
    }
}

/**
 * Vite inlines small `<img>` sources but always emits `<link>` icons as files, which would
 * leave the portable build with loose PNGs beside its one HTML file. This folds them in.
 */
function inlineHeadIcons(): Plugin {
    return {
        name: 'papertrail-inline-head-icons',
        transformIndexHtml: {
            order: 'pre',
            handler(html) {
                return html.replace(
                    /(<link rel="(?:icon|apple-touch-icon)"[^>]*href=")(\/src\/[^"]+\.png)(")/g,
                    (_, before, path, after) => {
                        const data = readFileSync(
                            fileURLToPath(new URL(`.${path}`, import.meta.url))
                        )
                        return `${before}data:image/png;base64,${data.toString('base64')}${after}`
                    }
                )
            }
        }
    }
}

/**
 * Stamps each sitemap URL with the date its page last changed in git, so the date moves only
 * when the page does rather than on every deploy. A build without `.git` ships no dates.
 */
function sitemapLastmod(): Plugin {
    let outDir = 'dist'
    return {
        name: 'papertrail-sitemap-lastmod',
        apply: 'build',
        configResolved(config) {
            outDir = config.build.outDir
        },
        writeBundle() {
            const path = fileURLToPath(new URL(`./${outDir}/sitemap.xml`, import.meta.url))
            const xml = readFileSync(path, 'utf8')
            const stamped = xml.replace(
                /<loc>https?:\/\/[^/<]+(\/[^<]*)<\/loc>/g,
                (match, pathname: string) => {
                    const name = pathname.replace(/^\/nl/, '').replace(/^\/|\/$/g, '') || 'index'
                    const date = git(['log', '-1', '--format=%cs', '--', `${name}.html`])
                    return date ? `${match}\n    <lastmod>${date}</lastmod>` : match
                }
            )
            writeFileSync(path, stamped)
        }
    }
}

/** Writes `sw.js` with the editor's hashed files, which only exist once the bundle does. */
function serviceWorker(): Plugin {
    let outDir = 'dist'
    return {
        name: 'papertrail-service-worker',
        apply: 'build',
        configResolved(config) {
            outDir = config.build.outDir
        },
        writeBundle(_options, bundle) {
            const template = readFileSync(
                fileURLToPath(new URL('./src/pwa/service-worker.js', import.meta.url)),
                'utf8'
            )
            writeFileSync(
                fileURLToPath(new URL(`./${outDir}/sw.js`, import.meta.url)),
                serviceWorkerSource(template, bundle as BundleFiles)
            )
        }
    }
}

function page(name: string): string {
    return fileURLToPath(new URL(`./${name}.html`, import.meta.url))
}

/**
 * The hosted build includes the landing at /, the editor at /app, the share viewer at
 * /s/<token>, the changelog, and the legal pages. The portable build is the editor
 * alone — no server to land on or share from.
 */
function pageInputs(mode: string): Record<string, string> {
    return mode === 'singlefile'
        ? { app: page('app') }
        : {
              index: page('index'),
              app: page('app'),
              share: page('share'),
              privacy: page('privacy'),
              terms: page('terms'),
              changelog: page('changelog'),
              features: page('features'),
              guide: page('guide'),
              404: page('404')
          }
}

export default defineConfig(({ mode }) => ({
    fmt: {
        semi: false,
        singleQuote: true,
        printWidth: 100,
        tabWidth: 4,
        trailingComma: 'none',
        endOfLine: 'lf',
        arrowParens: 'avoid',
        sortPackageJson: false,
        ignorePatterns: [
            'dist',
            'dist-single',
            'node_modules',
            'pnpm-lock.yaml',
            'reference',
            'tests/golden',
            'marketing'
        ]
    },
    lint: {
        env: {
            browser: true,
            es2024: true
        },
        categories: {
            correctness: 'error'
        },
        ignorePatterns: [
            'dist',
            'dist-single',
            'node_modules',
            'reference',
            'marketing',
            'dev-menu.config.ts',
            '**/.wrangler'
        ],
        rules: {
            'func-style': ['error', 'declaration'],
            'prefer-arrow-callback': 'error',
            'no-empty': [
                'error',
                {
                    allowEmptyCatch: false
                }
            ],
            'no-nested-ternary': 'error',
            'unicorn/no-new-array': 'off',
            'no-var': 'error',
            'prefer-const': 'error',
            eqeqeq: ['error', 'smart'],
            'typescript/consistent-type-definitions': ['error', 'type'],
            'typescript/consistent-type-imports': [
                'error',
                {
                    prefer: 'type-imports',
                    fixStyle: 'inline-type-imports'
                }
            ],
            'no-unused-vars': [
                'error',
                {
                    argsIgnorePattern: '^_',
                    varsIgnorePattern: '^_'
                }
            ],
            'vite-plus/prefer-vite-plus-imports': 'error'
        },
        overrides: [
            {
                files: ['scripts/**', 'vite.config.ts', 'worker/**'],
                env: {
                    node: true
                }
            },
            {
                files: ['worker/**'],
                rules: {
                    'vite-plus/prefer-vite-plus-imports': 'off'
                }
            },
            {
                files: ['scripts/**'],
                rules: {
                    'typescript/no-base-to-string': 'off',
                    'typescript/restrict-template-expressions': 'off'
                }
            },
            {
                files: ['**/*.d.ts'],
                rules: {
                    'typescript/consistent-type-definitions': 'off'
                }
            }
        ],
        options: {
            typeAware: true
        },
        jsPlugins: [
            {
                name: 'vite-plus',
                specifier: 'vite-plus/oxlint-plugin'
            }
        ]
    },
    // The portable build is opened straight off disk; the hosted one is served from the
    // Worker root and has to keep working at /s/<token>, where relative paths would not.
    base: mode === 'singlefile' ? './' : '/',
    plugins:
        mode === 'singlefile'
            ? [inlineHeadIcons(), viteSingleFile(), portableIndex()]
            : [pageRoutes(), sitemapLastmod(), serviceWorker()],
    // `public/` holds the share-link preview card, which only a server can be scraped from.
    publicDir: mode === 'singlefile' ? false : 'public',
    server: {
        // The Worker only accepts writes from APP_ORIGIN (localhost:5173 in worker/.dev.vars).
        // Drifting to 5174 would make every save 403 and degrade quietly to "Saved locally".
        port: 5173,
        strictPort: true,
        proxy: {
            '/api': 'http://localhost:8787',
            '/_ra': 'http://localhost:8787'
        }
    },
    define: buildInfo(),
    resolve: {
        alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url))
        }
    },
    build: {
        target: 'es2022',
        outDir: mode === 'singlefile' ? 'dist-single' : 'dist',
        emptyOutDir: true,
        rollupOptions: { input: pageInputs(mode) },
        // The portable build has to carry the fonts inline; the normal build fetches
        // only the family in use, so there they stay separate files.
        assetsInlineLimit: mode === 'singlefile' ? 1024 * 1024 : 4096
    },
    test: {
        include: ['tests/**/*.test.ts'],
        // Node 25+ ships a global localStorage that shadows jsdom's and is undefined without a file.
        execArgv: ['--no-experimental-webstorage']
    }
}))

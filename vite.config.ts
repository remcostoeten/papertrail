import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

/** Only the Worker routes /s/<token> to share.html; in dev this plugin stands in for it. */
function shareRoute(): Plugin {
  return {
    name: 'papertrail-share-route',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.url && /^\/s\/[^/?]*\/?(\?.*)?$/.test(req.url)) req.url = '/share.html'
        next()
      })
    },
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
            const data = readFileSync(fileURLToPath(new URL(`.${path}`, import.meta.url)))
            return `${before}data:image/png;base64,${data.toString('base64')}${after}`
          },
        )
      },
    },
  }
}

export default defineConfig(({ mode }) => ({
  // The portable build is opened straight off disk; the hosted one is served from the
  // Worker root and has to keep working at /s/<token>, where relative paths would not.
  base: mode === 'singlefile' ? './' : '/',
  plugins: mode === 'singlefile' ? [inlineHeadIcons(), viteSingleFile()] : [shareRoute()],
  // `public/` holds the share-link preview card, which only a server can be scraped from.
  publicDir: mode === 'singlefile' ? false : 'public',
  server: {
    // The Worker only accepts writes from APP_ORIGIN (localhost:5173 in worker/.dev.vars).
    // Drifting to 5174 would make every save 403 and degrade quietly to "Saved locally".
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': 'http://localhost:8787',
    },
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    target: 'es2022',
    outDir: mode === 'singlefile' ? 'dist-single' : 'dist',
    emptyOutDir: true,
    // The share viewer is a second page; the portable build has no server to share from.
    rollupOptions:
      mode === 'singlefile'
        ? undefined
        : {
            input: {
              index: fileURLToPath(new URL('./index.html', import.meta.url)),
              share: fileURLToPath(new URL('./share.html', import.meta.url)),
            },
          },
    // The portable build has to carry the fonts inline; the normal build fetches
    // only the family in use, so there they stay separate files.
    assetsInlineLimit: mode === 'singlefile' ? 1024 * 1024 : 4096,
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
}))

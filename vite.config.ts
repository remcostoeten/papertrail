import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig(({ mode }) => ({
  // The portable build is opened straight off disk; the hosted one is served from the
  // Worker root and has to keep working at /s/<token>, where relative paths would not.
  base: mode === 'singlefile' ? './' : '/',
  plugins: mode === 'singlefile' ? [viteSingleFile()] : [],
  server: {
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

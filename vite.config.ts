import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'singlefile' ? [viteSingleFile()] : [],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    target: 'es2022',
    outDir: mode === 'singlefile' ? 'dist-single' : 'dist',
    emptyOutDir: true,
    // The portable build has to carry the fonts inline; the normal build fetches
    // only the family in use, so there they stay separate files.
    assetsInlineLimit: mode === 'singlefile' ? 1024 * 1024 : 4096,
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
}))

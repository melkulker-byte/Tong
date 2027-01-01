import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig({
  plugins: [svelte(), viteSingleFile()],
  resolve: { dedupe: ['svelte', '@lucide/svelte', '@fontsource-variable/host-grotesk'] },
  server: {
    strictPort: true,
    fs: {
      allow: [
        '.',
        fileURLToPath(new URL('../../web/src', import.meta.url)),
        fileURLToPath(new URL('../../web/static/icon.svg', import.meta.url)),
      ],
    },
  },
})

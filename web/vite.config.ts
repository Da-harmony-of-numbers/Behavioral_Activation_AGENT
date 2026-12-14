import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { defineConfig } from 'vite'

const safari16_4 = (16 << 16) | (4 << 8)

export default defineConfig({
  resolve: { tsconfigPaths: true },
  css: {
    transformer: 'lightningcss',
    lightningcss: {
      targets: {
        safari: safari16_4,
        ios_saf: safari16_4,
      },
    },
  },
  build: {
    target: ['es2022', 'safari16.4'],
    cssTarget: 'safari16.4',
  },
  plugins: [nitro(), tailwindcss(), tanstackStart(), viteReact()],
})

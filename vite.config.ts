import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// 用 fileURLToPath 而不是 __dirname：Vite 8 的 native config loader 不支持 __dirname，
// 且路径含中文时 import.meta.url 需要解码，fileURLToPath 会一并处理。
const rootDir = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(rootDir, './src'),
    },
  },
  // Tauri 需要固定端口，并且不要自动切换
  server: {
    port: 5173,
    strictPort: true,
    watch: {
      ignored: ['**/src-tauri/**'],
    },
  },
  build: {
    target: 'esnext',
    // Vite 8 默认使用 Oxc 压缩器；不指定 'esbuild'，避免额外依赖 esbuild。
    sourcemap: false,
  },
})
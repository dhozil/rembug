import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// Hash routing + relative asset base so the built app can be opened from a
// static host or a plain file path without a server rewrite rule.
export default defineConfig({
  base: './',
  plugins: [vue()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          genlayer: ['genlayer-js'],
          vue: ['vue', 'vue-router'],
        },
      },
    },
  },
})

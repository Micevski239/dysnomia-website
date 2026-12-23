import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Same /media proxy as vercel.json, for local development
  server: {
    proxy: {
      '/media': {
        target: 'https://smwoaijqdvddujsmkcsv.supabase.co',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/media/, '/storage/v1/object/public/product-images'),
      },
    },
  },
  build: {
    sourcemap: false,
    minify: 'esbuild',
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          supabase: ['@supabase/supabase-js'],
          charts: ['recharts'],
        },
      },
    },
  },
  esbuild: {
    drop: ['console', 'debugger'],
  },
})

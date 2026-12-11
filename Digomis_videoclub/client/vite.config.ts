import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 4110,
    strictPort: true,
    proxy: {
      '/api': { target: 'http://localhost:4100', changeOrigin: true },
    },
  },
});

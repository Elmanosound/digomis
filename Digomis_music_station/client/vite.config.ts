import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 4310,
    strictPort: true,
    proxy: {
      '/api': { target: 'http://localhost:4300', changeOrigin: true },
    },
  },
});

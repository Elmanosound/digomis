import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 4210,
    strictPort: true,
    proxy: {
      '/api': { target: 'http://localhost:4200', changeOrigin: true },
    },
  },
});

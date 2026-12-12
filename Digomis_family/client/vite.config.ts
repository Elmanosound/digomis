import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

const server = 'http://localhost:4400';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, '../shared/src'),
    },
  },
  server: {
    port: 4410,
    strictPort: true,
    proxy: {
      '/api': server,
      '/uploads': server,
      '/socket.io': { target: server, ws: true },
    },
  },
});

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Semua panggilan /api diteruskan ke backend, jadi cookie login satu origin dan tidak perlu CORS.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': 'http://localhost:3000' } },
});

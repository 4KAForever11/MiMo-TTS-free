import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Electron production windows load index.html via file://, so assets must be relative.
  base: './',
  build: { outDir: 'dist' },
});

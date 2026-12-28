import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',   // works at the top of a domain and in a folder, like GitHub Pages
  plugins: [react(), tailwindcss()],
  test: { include: ['src/**/*.test.ts'] },
});

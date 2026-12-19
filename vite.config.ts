import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Relative base so the build works at https://<user>.github.io/<repo>/ and locally.
  base: './',
  plugins: [react()],
  test: {
    environment: 'node',
  },
});

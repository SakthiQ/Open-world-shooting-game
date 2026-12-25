import { defineConfig } from 'vitest/config';

// Some tests play out whole days, which takes a while on GitHub's computers.
export default defineConfig({ test: { testTimeout: 60000 } });

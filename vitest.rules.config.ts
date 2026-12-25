import { defineConfig } from 'vitest/config';

/** Tests of firestore.rules. They need the Firestore emulator: run them with `npm run test:e2e`. */
export default defineConfig({
  test: { environment: 'node', include: ['tests/rules/**/*.test.ts'] },
});

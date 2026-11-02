import { defineConfig } from 'vitest/config'

// Front-end unit tests only: the pure helpers in src/. The API and ML service have their own suites (see tests/README.md).
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})

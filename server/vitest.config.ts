import { config as loadDotenv } from 'dotenv'
import path from 'node:path'
import { defineConfig } from 'vitest/config'

loadDotenv({ path: path.resolve(import.meta.dirname, '.env.test'), override: true })

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    fileParallelism: false,
  },
})

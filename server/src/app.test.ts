import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createApp } from './app.js'
import { loadEnv } from './config/env.js'
import { createDatabaseClient, type DatabaseClient } from './db/prisma.js'
import { loadTestEnv } from './test/dbGuard.js'

describe('GET /api/health', () => {
  it('returns 200 with { status: "ok", database: "ok" } when database ping succeeds', async () => {
    const app = createApp({
      clientOrigin: 'http://localhost:5173',
      pingDatabase: async () => undefined,
    })

    const response = await request(app).get('/api/health')

    expect(response.status).toBe(200)
    expect(response.body).toEqual({ status: 'ok', database: 'ok' })
  })

  it('returns 503 without crashing when database ping fails', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const app = createApp({
      clientOrigin: 'http://localhost:5173',
      pingDatabase: async () => {
        throw new Error('Connection refused')
      },
    })

    const response = await request(app).get('/api/health')

    expect(response.status).toBe(503)
    expect(response.body).toEqual({ status: 'error', database: 'error' })
    consoleSpy.mockRestore()
  })

  describe('live ruralcare_test database ping', () => {
    let db: DatabaseClient

    beforeAll(() => {
      const dbUrl = loadTestEnv()
      db = createDatabaseClient(dbUrl)
    })

    afterAll(async () => {
      await db.closeDatabase()
    })

    it('pings PostgreSQL ruralcare_test via Prisma and returns 200 ok', async () => {
      const env = loadEnv()
      const app = createApp({
        clientOrigin: env.CLIENT_ORIGIN,
        pingDatabase: db.pingDatabase,
        prisma: db.prisma,
        jwtSecret: env.JWT_SECRET,
        jwtExpiresIn: env.JWT_EXPIRES_IN,
        nodeEnv: env.NODE_ENV,
      })

      const response = await request(app).get('/api/health')

      expect(response.status).toBe(200)
      expect(response.body).toEqual({ status: 'ok', database: 'ok' })
    })
  })
})

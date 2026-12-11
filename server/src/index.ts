import { createApp } from './app.js'
import { loadEnv } from './config/env.js'
import { createDatabaseClient } from './db/prisma.js'

const env = loadEnv()
const db = createDatabaseClient(env.DATABASE_URL)
const app = createApp({
  clientOrigin: env.CLIENT_ORIGIN,
  pingDatabase: db.pingDatabase,
  prisma: db.prisma,
  jwtSecret: env.JWT_SECRET,
  jwtExpiresIn: env.JWT_EXPIRES_IN,
  nodeEnv: env.NODE_ENV,
})

const server = app.listen(env.PORT, () => {
  console.log(`RuralCare Bridge server listening on http://localhost:${env.PORT}`)
})

async function shutdown(signal: string): Promise<void> {
  console.log(`Received ${signal}, shutting down server...`)
  server.close(async () => {
    await db.closeDatabase()
    process.exit(0)
  })
}

process.on('SIGINT', () => {
  void shutdown('SIGINT')
})

process.on('SIGTERM', () => {
  void shutdown('SIGTERM')
})

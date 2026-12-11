import { PrismaPg } from '@prisma/adapter-pg'
import { Pool } from 'pg'
import { PrismaClient } from '../generated/prisma/client.js'

export interface DatabaseClient {
  prisma: PrismaClient
  pingDatabase: () => Promise<void>
  closeDatabase: () => Promise<void>
}

export function createDatabaseClient(connectionString: string): DatabaseClient {
  const pool = new Pool({ connectionString })
  const adapter = new PrismaPg(pool)
  const prisma = new PrismaClient({ adapter })

  async function pingDatabase(): Promise<void> {
    await prisma.$queryRaw`SELECT 1`
  }

  async function closeDatabase(): Promise<void> {
    await prisma.$disconnect()
    await pool.end()
  }

  return { prisma, pingDatabase, closeDatabase }
}

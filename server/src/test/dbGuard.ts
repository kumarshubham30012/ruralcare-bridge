import { config as loadDotenv } from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { PrismaClient } from '../generated/prisma/client.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const serverRoot = path.resolve(currentDir, '../..')

export function loadTestEnv(): string {
  loadDotenv({ path: path.join(serverRoot, '.env.test'), override: true })
  const url = process.env.DATABASE_URL
  assertTestDatabaseUrl(url)
  return url
}

export function assertTestDatabaseUrl(databaseUrl: string | undefined): asserts databaseUrl is string {
  if (!databaseUrl || !databaseUrl.includes('ruralcare_test')) {
    throw new Error(
      `Refusing to run test DB setup: DATABASE_URL must include "ruralcare_test" (received: ${databaseUrl ?? 'undefined'})`,
    )
  }
}

export async function resetTestDatabase(prisma: PrismaClient): Promise<void> {
  assertTestDatabaseUrl(process.env.DATABASE_URL)

  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      "audit_logs",
      "sync_conflicts",
      "sync_events",
      "in_app_notifications",
      "follow_ups",
      "referral_status_history",
      "referrals",
      "consultation_messages",
      "demo_prescriptions",
      "doctor_notes",
      "ai_drafts",
      "clinical_observations",
      "consultation_requests",
      "consent_records",
      "patients",
      "doctor_profiles",
      "users",
      "facilities"
    RESTART IDENTITY CASCADE
  `)
}

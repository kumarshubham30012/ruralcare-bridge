import crypto from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { DEMO_USER_IDS, seedDatabase } from './seedData.js'
import { createDatabaseClient, type DatabaseClient } from '../db/prisma.js'
import { assertTestDatabaseUrl, loadTestEnv, resetTestDatabase } from '../test/dbGuard.js'

describe('Phase 3 database invariants on ruralcare_test', () => {
  let db: DatabaseClient

  beforeAll(() => {
    const dbUrl = loadTestEnv()
    db = createDatabaseClient(dbUrl)
  })

  beforeEach(async () => {
    await resetTestDatabase(db.prisma)
    await seedDatabase(db.prisma, 'test')
  })

  afterAll(async () => {
    await db.closeDatabase()
  })

  it('assertTestDatabaseUrl throws unless DATABASE_URL contains ruralcare_test', () => {
    expect(() => assertTestDatabaseUrl('postgresql://shubham@localhost:5432/ruralcare_dev')).toThrow(
      /ruralcare_test/,
    )
    expect(() => assertTestDatabaseUrl(undefined)).toThrow(/ruralcare_test/)
    expect(() =>
      assertTestDatabaseUrl('postgresql://shubham@localhost:5432/ruralcare_test'),
    ).not.toThrow()
  })

  it('seedDatabase refuses to run when NODE_ENV=production', async () => {
    await expect(seedDatabase(db.prisma, 'production')).rejects.toThrow(/NODE_ENV=production/)
  })

  it('rejects UPDATE and DELETE on clinical_observations via PostgreSQL trigger while allowing supersedes insert', async () => {
    const patientId = '33333333-3333-4333-8333-333333333301'
    const consentId = crypto.randomUUID()
    const consultId = crypto.randomUUID()
    const obs1Id = crypto.randomUUID()
    const obs2Id = crypto.randomUUID()
    const now = new Date()

    await db.prisma.consentRecord.create({
      data: {
        id: consentId,
        patientId,
        consentVersion: 'v1.0-demo',
        consentGiven: true,
        createdBy: DEMO_USER_IDS.worker1,
        deviceId: 'test-device-a',
        clientCreatedAt: now,
      },
    })

    await db.prisma.consultationRequest.create({
      data: {
        id: consultId,
        patientId,
        consentId,
        createdBy: DEMO_USER_IDS.worker1,
        chiefComplaintSummary: 'Demo test complaint',
        deviceId: 'test-device-a',
        clientCreatedAt: now,
      },
    })

    await db.prisma.clinicalObservation.create({
      data: {
        id: obs1Id,
        patientId,
        consultationRequestId: consultId,
        observationType: 'blood_pressure',
        valueJson: { systolic: 120, diastolic: 80, unit: 'mmHg' },
        createdBy: DEMO_USER_IDS.worker1,
        deviceId: 'test-device-a',
        clientCreatedAt: now,
      },
    })

    await expect(
      db.prisma.$executeRaw`UPDATE "clinical_observations" SET "device_id" = 'tampered' WHERE "id" = ${obs1Id}::uuid`,
    ).rejects.toThrow(/insert-only/)

    await expect(
      db.prisma.$executeRaw`DELETE FROM "clinical_observations" WHERE "id" = ${obs1Id}::uuid`,
    ).rejects.toThrow(/insert-only/)

    const correction = await db.prisma.clinicalObservation.create({
      data: {
        id: obs2Id,
        patientId,
        consultationRequestId: consultId,
        observationType: 'blood_pressure',
        valueJson: { systolic: 150, diastolic: 100, unit: 'mmHg' },
        createdBy: DEMO_USER_IDS.worker2,
        deviceId: 'test-device-b',
        supersedesObservationId: obs1Id,
        clientCreatedAt: now,
      },
    })

    expect(correction.supersedesObservationId).toBe(obs1Id)
  })

  it('rejects duplicate sync_events idempotency_key', async () => {
    const sharedIdempotencyKey = crypto.randomUUID()
    const entityId = crypto.randomUUID()

    await db.prisma.syncEvent.create({
      data: {
        id: crypto.randomUUID(),
        actorUserId: DEMO_USER_IDS.worker1,
        idempotencyKey: sharedIdempotencyKey,
        entityType: 'patient',
        entityId,
        deviceId: 'test-device-a',
        requestHash: 'abc123',
        responseStatus: 201,
        responseBodyJson: { ok: true },
      },
    })

    await expect(
      db.prisma.syncEvent.create({
        data: {
          id: crypto.randomUUID(),
          actorUserId: DEMO_USER_IDS.worker1,
          idempotencyKey: sharedIdempotencyKey,
          entityType: 'patient',
          entityId,
          deviceId: 'test-device-a',
          requestHash: 'abc123',
          responseStatus: 201,
          responseBodyJson: { ok: true },
        },
      }),
    ).rejects.toThrow(/Unique constraint/i)
  })
})

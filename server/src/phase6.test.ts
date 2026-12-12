import crypto from 'node:crypto'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from './app.js'
import { loadEnv } from './config/env.js'
import { createDatabaseClient, type DatabaseClient } from './db/prisma.js'
import { DEMO_ONLY_PASSWORDS, DEMO_PATIENT_IDS, seedDatabase } from './db/seedData.js'
import { loadTestEnv, resetTestDatabase } from './test/dbGuard.js'

describe('Phase 6 referral state machine, follow-ups, notifications, and worker ops on ruralcare_test', () => {
  let db: DatabaseClient
  let app: ReturnType<typeof createApp>

  beforeAll(() => {
    const dbUrl = loadTestEnv()
    db = createDatabaseClient(dbUrl)
    const env = loadEnv()
    app = createApp({
      clientOrigin: env.CLIENT_ORIGIN,
      pingDatabase: db.pingDatabase,
      prisma: db.prisma,
      jwtSecret: env.JWT_SECRET,
      jwtExpiresIn: env.JWT_EXPIRES_IN,
      nodeEnv: 'test',
      loginRateLimitMax: 100,
    })
  })

  beforeEach(async () => {
    await resetTestDatabase(db.prisma)
    await seedDatabase(db.prisma, 'test')
  })

  afterAll(async () => {
    await db.closeDatabase()
  })

  async function loginAs(username: string, password: string) {
    const agent = request.agent(app)
    const res = await agent.post('/api/auth/login').send({ username, password })
    expect(res.status).toBe(200)
    return agent
  }

  async function createAcceptedConsultation(patientId: string = DEMO_PATIENT_IDS.patient1) {
    const workerAgent = await loginAs('demo.worker.1', DEMO_ONLY_PASSWORDS.worker)
    const doctorAgent = await loginAs('demo.doctor.approved', DEMO_ONLY_PASSWORDS.doctor)

    const consentId = crypto.randomUUID()
    await workerAgent.post('/api/consents').send({
      id: consentId,
      patientId,
      consentVersion: 'v1.0-prototype',
      consentGiven: true,
      noticeLanguage: 'en',
      deviceId: 'worker-dev-1',
      clientCreatedAt: '2026-12-10T09:00:00Z',
    })

    const consultId = crypto.randomUUID()
    const createRes = await workerAgent.post('/api/consultations').send({
      id: consultId,
      patientId,
      consentId,
      chiefComplaintSummary: 'Persistent fever requiring specialist evaluation',
      deviceId: 'worker-dev-1',
      clientCreatedAt: '2026-12-12T08:00:00Z',
    })
    expect(createRes.status).toBe(201)

    const acceptRes = await doctorAgent.post(`/api/doctor/consultations/${consultId}/accept`).send({})
    expect(acceptRes.status).toBe(200)

    return { consultId, workerAgent, doctorAgent }
  }

  it('enforces the 8-state referral machine, rejects invalid transitions (including created -> closed), records history per change, and gates roles per transition', async () => {
    const { consultId, workerAgent, doctorAgent } = await createAcceptedConsultation(
      DEMO_PATIENT_IDS.patient1,
    )
    const patient1Agent = await loginAs('demo.patient.1', DEMO_ONLY_PASSWORDS.patient)
    const patient2Agent = await loginAs('demo.patient.2', DEMO_ONLY_PASSWORDS.patient)

    // Worker and patient cannot create referrals
    const workerCreate = await workerAgent.post('/api/referrals').send({
      consultationRequestId: consultId,
      targetFacilityType: 'District_Hospital',
      targetFacilityName: 'Demo District Hospital Nabha',
      reasonCategory: 'specialist_review',
      clinicalSummary: 'Secret referral clinical summary for specialist review.',
    })
    expect(workerCreate.status).toBe(403)

    const patientCreate = await patient1Agent.post('/api/referrals').send({
      consultationRequestId: consultId,
      targetFacilityType: 'District_Hospital',
      targetFacilityName: 'Demo District Hospital Nabha',
      reasonCategory: 'specialist_review',
      clinicalSummary: 'Secret referral clinical summary for specialist review.',
    })
    expect(patientCreate.status).toBe(403)

    // Doctor creates referral -> initial state is always 'created' (never closed)
    const createRes = await doctorAgent.post('/api/referrals').send({
      consultationRequestId: consultId,
      targetFacilityType: 'District_Hospital',
      targetFacilityName: 'Demo District Hospital Nabha',
      reasonCategory: 'specialist_review',
      clinicalSummary: 'Secret referral clinical summary for specialist review.',
    })
    expect(createRes.status).toBe(201)
    const referralId = createRes.body.referral.id as string
    expect(createRes.body.referral.status).toBe('created')
    expect(createRes.body.referral.statusHistory).toHaveLength(1)

    // Invalid direct transition created -> closed must be rejected (422)
    const invalidJump = await doctorAgent.patch(`/api/referrals/${referralId}/transition`).send({
      toStatus: 'closed',
    })
    expect(invalidJump.status).toBe(422)

    // Patient 2 cannot view or transition Patient 1's referral (403)
    expect((await patient2Agent.get(`/api/referrals/${referralId}`)).status).toBe(403)
    expect(
      (
        await patient2Agent.patch(`/api/referrals/${referralId}/transition`).send({
          toStatus: 'patient_attended',
        })
      ).status,
    ).toBe(403)
    const p2List = await patient2Agent.get('/api/referrals')
    expect(p2List.status).toBe(200)
    expect(p2List.body.referrals).toHaveLength(0)

    // Patient 1 cannot move created -> awaiting_acceptance (403)
    expect(
      (
        await patient1Agent.patch(`/api/referrals/${referralId}/transition`).send({
          toStatus: 'awaiting_acceptance',
        })
      ).status,
    ).toBe(403)

    // 1. created -> awaiting_acceptance (doctor)
    expect(
      (
        await doctorAgent.patch(`/api/referrals/${referralId}/transition`).send({
          toStatus: 'awaiting_acceptance',
          note: 'Sent to Demo District Hospital queue',
        })
      ).status,
    ).toBe(200)

    // 2. awaiting_acceptance -> accepted (worker)
    expect(
      (
        await workerAgent.patch(`/api/referrals/${referralId}/transition`).send({
          toStatus: 'accepted',
        })
      ).status,
    ).toBe(200)

    // 3. accepted -> appointment_scheduled (worker)
    expect(
      (
        await workerAgent.patch(`/api/referrals/${referralId}/transition`).send({
          toStatus: 'appointment_scheduled',
          appointmentDate: '2026-12-20',
        })
      ).status,
    ).toBe(200)

    // Doctor cannot mark patient_attended (403)
    expect(
      (
        await doctorAgent.patch(`/api/referrals/${referralId}/transition`).send({
          toStatus: 'patient_attended',
        })
      ).status,
    ).toBe(403)

    // 4. appointment_scheduled -> patient_attended (patient)
    expect(
      (
        await patient1Agent.patch(`/api/referrals/${referralId}/transition`).send({
          toStatus: 'patient_attended',
        })
      ).status,
    ).toBe(200)

    // Doctor cannot mark feedback_pending (403)
    expect(
      (
        await doctorAgent.patch(`/api/referrals/${referralId}/transition`).send({
          toStatus: 'feedback_pending',
        })
      ).status,
    ).toBe(403)

    // 5. patient_attended -> feedback_pending (worker)
    expect(
      (
        await workerAgent.patch(`/api/referrals/${referralId}/transition`).send({
          toStatus: 'feedback_pending',
        })
      ).status,
    ).toBe(200)

    // Worker operations view includes referrals awaiting feedback
    const opsBeforeFeedback = await workerAgent.get('/api/worker/operations')
    expect(opsBeforeFeedback.status).toBe(200)
    expect(
      opsBeforeFeedback.body.referralsAwaitingFeedback.some(
        (r: { id: string }) => r.id === referralId,
      ),
    ).toBe(true)

    // Worker cannot mark feedback_received (403)
    expect(
      (
        await workerAgent.patch(`/api/referrals/${referralId}/transition`).send({
          toStatus: 'feedback_received',
          feedbackNotes: 'Unauthorized feedback note',
        })
      ).status,
    ).toBe(403)

    // 6. feedback_pending -> feedback_received (doctor)
    expect(
      (
        await doctorAgent.patch(`/api/referrals/${referralId}/transition`).send({
          toStatus: 'feedback_received',
          feedbackNotes: 'Specialist feedback note: continue hydration.',
        })
      ).status,
    ).toBe(200)

    // Worker cannot close referral (403)
    expect(
      (
        await workerAgent.patch(`/api/referrals/${referralId}/transition`).send({
          toStatus: 'closed',
        })
      ).status,
    ).toBe(403)

    // 7. feedback_received -> closed (doctor)
    const closedRes = await doctorAgent.patch(`/api/referrals/${referralId}/transition`).send({
      toStatus: 'closed',
    })
    expect(closedRes.status).toBe(200)
    expect(closedRes.body.referral.status).toBe('closed')
    expect(closedRes.body.referral.plainLanguageStatus).toContain('complete')

    // History row written on creation + all 7 transitions = 8 rows
    const historyRows = await db.prisma.referralStatusHistory.findMany({
      where: { referralId },
      orderBy: { changedAtServer: 'asc' },
    })
    expect(historyRows.map((h) => h.toStatus)).toEqual([
      'created',
      'awaiting_acceptance',
      'accepted',
      'appointment_scheduled',
      'patient_attended',
      'feedback_pending',
      'feedback_received',
      'closed',
    ])

    // Audit entries contain NO medical text or patient names
    const auditLogs = await db.prisma.auditLog.findMany()
    const serializedAudit = JSON.stringify(auditLogs, (_k, v) =>
      typeof v === 'bigint' ? v.toString() : v,
    )
    expect(serializedAudit).not.toContain('Secret referral clinical summary')
    expect(serializedAudit).not.toContain('Specialist feedback note')
    expect(serializedAudit).not.toContain('Persistent fever')
    expect(serializedAudit).not.toContain('Simran Demo Patient')
  })

  it('computes missed follow-ups on read without storing missed in DB, populates worker operations, and manages in-app notification read/unread state', async () => {
    const { consultId, workerAgent, doctorAgent } = await createAcceptedConsultation(
      DEMO_PATIENT_IDS.patient1,
    )
    const patient1Agent = await loginAs('demo.patient.1', DEMO_ONLY_PASSWORDS.patient)
    const patient2Agent = await loginAs('demo.patient.2', DEMO_ONLY_PASSWORDS.patient)

    // Schedule one past-dated follow-up and one future follow-up
    const pastRes = await doctorAgent.post('/api/follow-ups').send({
      consultationRequestId: consultId,
      scheduledDate: '2024-01-10',
      instructions: 'Secret follow-up clinical instructions check BP',
    })
    expect(pastRes.status).toBe(201)
    const pastFollowUpId = pastRes.body.followUp.id as string

    const futureRes = await doctorAgent.post('/api/follow-ups').send({
      consultationRequestId: consultId,
      scheduledDate: '2029-05-15',
      instructions: 'Upcoming demo review check',
    })
    expect(futureRes.status).toBe(201)

    // Computed as missed when listed, NOT stored as missed in DB
    const missedList = await patient1Agent.get('/api/follow-ups?filter=missed')
    expect(missedList.status).toBe(200)
    expect(missedList.body.followUps).toHaveLength(1)
    expect(missedList.body.followUps[0].id).toBe(pastFollowUpId)
    expect(missedList.body.followUps[0].computedStatus).toBe('missed')
    expect(missedList.body.followUps[0].status).toBe('scheduled')

    const dbRow = await db.prisma.followUp.findUniqueOrThrow({ where: { id: pastFollowUpId } })
    expect(dbRow.status).toBe('scheduled')

    // Worker operations view includes missedFollowUps and pendingConsultations
    const opsRes = await workerAgent.get('/api/worker/operations')
    expect(opsRes.status).toBe(200)
    expect(opsRes.body.counts.missedFollowUps).toBe(1)
    expect(opsRes.body.counts.pendingConsultations).toBe(1)

    // Patient cannot complete follow-up (403); worker can complete it
    expect((await patient1Agent.patch(`/api/follow-ups/${pastFollowUpId}/complete`)).status).toBe(403)
    const completeRes = await workerAgent.patch(`/api/follow-ups/${pastFollowUpId}/complete`)
    expect(completeRes.status).toBe(200)
    expect(completeRes.body.followUp.computedStatus).toBe('completed')

    // In-app notifications created for patient1 with read/unread toggling
    const notifList = await patient1Agent.get('/api/notifications')
    expect(notifList.status).toBe(200)
    expect(notifList.body.unreadCount).toBeGreaterThanOrEqual(2)
    const firstNotifId = notifList.body.notifications[0].id as string

    // Another user cannot toggle patient1's notification (403)
    expect(
      (await patient2Agent.patch(`/api/notifications/${firstNotifId}/read`).send({ isRead: true }))
        .status,
    ).toBe(403)

    const markReadRes = await patient1Agent
      .patch(`/api/notifications/${firstNotifId}/read`)
      .send({ isRead: true })
    expect(markReadRes.status).toBe(200)
    expect(markReadRes.body.notification.isRead).toBe(true)

    const markUnreadRes = await patient1Agent
      .patch(`/api/notifications/${firstNotifId}/read`)
      .send({ isRead: false })
    expect(markUnreadRes.status).toBe(200)
    expect(markUnreadRes.body.notification.isRead).toBe(false)

    const markAllRes = await patient1Agent.post('/api/notifications/mark-all-read')
    expect(markAllRes.status).toBe(200)
    const afterAll = await patient1Agent.get('/api/notifications?unreadOnly=true')
    expect(afterAll.body.unreadCount).toBe(0)
    expect(afterAll.body.notifications).toHaveLength(0)

    // Audit entries contain no instructions text
    const auditLogs = await db.prisma.auditLog.findMany()
    const serializedAudit = JSON.stringify(auditLogs, (_k, v) =>
      typeof v === 'bigint' ? v.toString() : v,
    )
    expect(serializedAudit).not.toContain('Secret follow-up clinical instructions')
    expect(serializedAudit).not.toContain('Upcoming demo review check')
  })
})

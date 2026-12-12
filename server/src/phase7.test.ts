import crypto from 'node:crypto'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from './app.js'
import { loadEnv } from './config/env.js'
import { createDatabaseClient, type DatabaseClient } from './db/prisma.js'
import {
  DEMO_FACILITY_ID,
  DEMO_ONLY_PASSWORDS,
  DEMO_PATIENT_IDS,
  DEMO_USER_IDS,
  seedDatabase,
} from './db/seedData.js'
import { loadTestEnv, resetTestDatabase } from './test/dbGuard.js'

describe('Phase 7 thin admin module on ruralcare_test', () => {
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

  it('returns 403 for every non-admin role on every /api/admin route', async () => {
    const patientAgent = await loginAs('demo.patient.1', DEMO_ONLY_PASSWORDS.patient)
    const workerAgent = await loginAs('demo.worker.1', DEMO_ONLY_PASSWORDS.worker)
    const doctorAgent = await loginAs('demo.doctor.approved', DEMO_ONLY_PASSWORDS.doctor)
    const pendingDoctorAgent = await loginAs('demo.doctor.pending', DEMO_ONLY_PASSWORDS.doctor)

    for (const agent of [patientAgent, workerAgent, doctorAgent, pendingDoctorAgent]) {
      expect((await agent.get('/api/admin/users')).status).toBe(403)
      expect(
        (
          await agent
            .patch(`/api/admin/doctors/${DEMO_USER_IDS.doctorPending}/verify`)
            .send({ decision: 'verified' })
        ).status,
      ).toBe(403)
      expect(
        (
          await agent
            .patch(`/api/admin/workers/${DEMO_USER_IDS.worker1}/verify`)
            .send({ decision: 'approved' })
        ).status,
      ).toBe(403)
      expect(
        (
          await agent
            .patch(`/api/admin/users/${DEMO_USER_IDS.worker1}/status`)
            .send({ isActive: false })
        ).status,
      ).toBe(403)
      expect((await agent.get('/api/admin/facilities')).status).toBe(403)
      expect(
        (
          await agent.post('/api/admin/facilities').send({
            name: 'Unauthorized Clinic',
            facilityType: 'PHC',
            locality: 'Nabha',
          })
        ).status,
      ).toBe(403)
      expect((await agent.get('/api/admin/monitoring')).status).toBe(403)
      expect((await agent.get('/api/admin/audit-logs')).status).toBe(403)
    }
  })

  it('blocks admin from creating or editing clinical notes, prescriptions, observations, or referral decisions (403)', async () => {
    const workerAgent = await loginAs('demo.worker.1', DEMO_ONLY_PASSWORDS.worker)
    const doctorAgent = await loginAs('demo.doctor.approved', DEMO_ONLY_PASSWORDS.doctor)
    const adminAgent = await loginAs('demo.admin', DEMO_ONLY_PASSWORDS.admin)

    const consentId = crypto.randomUUID()
    await workerAgent.post('/api/consents').send({
      id: consentId,
      patientId: DEMO_PATIENT_IDS.patient1,
      consentVersion: 'v1.0',
      consentGiven: true,
      deviceId: 'worker-dev-1',
      clientCreatedAt: '2026-12-10T09:00:00Z',
    })

    const consultId = crypto.randomUUID()
    await workerAgent.post('/api/consultations').send({
      id: consultId,
      patientId: DEMO_PATIENT_IDS.patient1,
      consentId,
      chiefComplaintSummary: 'Fever for clinical test',
      deviceId: 'worker-dev-1',
      clientCreatedAt: '2026-12-12T08:00:00Z',
    })
    await doctorAgent.post(`/api/doctor/consultations/${consultId}/accept`).send({})

    const refRes = await doctorAgent.post('/api/referrals').send({
      consultationRequestId: consultId,
      targetFacilityType: 'CHC',
      targetFacilityName: 'Demo CHC Bhadson',
      reasonCategory: 'specialist_review',
      clinicalSummary: 'Needs CHC follow-up review in prototype.',
    })
    expect(refRes.status).toBe(201)
    const referralId = refRes.body.referral.id as string

    // Admin gets 403 on every clinical/referral endpoint
    expect(
      (
        await adminAgent.post(`/api/doctor/consultations/${consultId}/notes`).send({
          assessmentNotes: 'Admin clinical attempt',
        })
      ).status,
    ).toBe(403)
    expect(
      (
        await adminAgent.patch(`/api/doctor/consultations/${consultId}/notes`).send({
          assessmentNotes: 'Admin clinical edit attempt',
        })
      ).status,
    ).toBe(403)
    expect(
      (
        await adminAgent.post(`/api/doctor/consultations/${consultId}/prescription`).send({
          medications: [
            {
              medicationName: 'Demo Tablet',
              strengthText: '10mg',
              instructionsText: 'Once daily',
              durationText: '2 days',
            },
          ],
        })
      ).status,
    ).toBe(403)
    expect(
      (
        await adminAgent.post('/api/observations').send({
          id: crypto.randomUUID(),
          patientId: DEMO_PATIENT_IDS.patient1,
          consultationRequestId: consultId,
          observationType: 'temperature_c',
          value: { celsius: 38, unit: 'C' },
          deviceId: 'admin-dev',
          clientCreatedAt: '2026-12-12T08:30:00Z',
        })
      ).status,
    ).toBe(403)
    expect(
      (
        await adminAgent.post('/api/referrals').send({
          consultationRequestId: consultId,
          targetFacilityType: 'CHC',
          targetFacilityName: 'Demo CHC',
          reasonCategory: 'specialist_review',
          clinicalSummary: 'Admin referral attempt summary text.',
        })
      ).status,
    ).toBe(403)
    expect(
      (
        await adminAgent.patch(`/api/referrals/${referralId}/transition`).send({
          toStatus: 'awaiting_acceptance',
        })
      ).status,
    ).toBe(403)
  })

  it('blocks suspended users from login and existing cookie sessions, and grants doctor access immediately after approval', async () => {
    const adminAgent = await loginAs('demo.admin', DEMO_ONLY_PASSWORDS.admin)

    // 1. Existing session stops working immediately when suspended
    const workerAgent = await loginAs('demo.worker.1', DEMO_ONLY_PASSWORDS.worker)
    expect((await workerAgent.get('/api/auth/me')).status).toBe(200)

    const suspendRes = await adminAgent
      .patch(`/api/admin/users/${DEMO_USER_IDS.worker1}/status`)
      .send({ isActive: false })
    expect(suspendRes.status).toBe(200)
    expect(suspendRes.body.isActive).toBe(false)

    // Existing cookie rejected (401) and fresh login rejected (401)
    expect((await workerAgent.get('/api/auth/me')).status).toBe(401)
    expect((await workerAgent.get('/api/patients')).status).toBe(401)
    const suspendedLogin = await request(app).post('/api/auth/login').send({
      username: 'demo.worker.1',
      password: DEMO_ONLY_PASSWORDS.worker,
    })
    expect(suspendedLogin.status).toBe(401)

    // Reactivate restores login
    const reactivateRes = await adminAgent
      .patch(`/api/admin/users/${DEMO_USER_IDS.worker1}/status`)
      .send({ isActive: true })
    expect(reactivateRes.status).toBe(200)
    await loginAs('demo.worker.1', DEMO_ONLY_PASSWORDS.worker)

    // 2. Pending doctor is blocked before approval and immediately allowed right after approval
    const pendingDoctorAgent = await loginAs('demo.doctor.pending', DEMO_ONLY_PASSWORDS.doctor)
    expect((await pendingDoctorAgent.get('/api/doctor/queue')).status).toBe(403)

    const verifyRes = await adminAgent
      .patch(`/api/admin/doctors/${DEMO_USER_IDS.doctorPending}/verify`)
      .send({ decision: 'verified' })
    expect(verifyRes.status).toBe(200)
    expect(verifyRes.body.disclaimer).toContain('Demo verification, not an official credential check')

    // Same existing session gains immediate access because requireAuth reads fresh DB state
    expect((await pendingDoctorAgent.get('/api/doctor/queue')).status).toBe(200)

    // 3. Pending worker approval + facility assignment
    const regWorkerAgent = request.agent(app)
    const regRes = await regWorkerAgent.post('/api/auth/register').send({
      username: 'pending.worker.demo',
      password: 'demo-worker-password-123',
      displayName: 'Pending Worker Demo',
      role: 'health_worker',
    })
    expect(regRes.status).toBe(201)
    const newWorkerId = regRes.body.user.id as string
    expect((await regWorkerAgent.get('/api/patients')).status).toBe(403)

    const approveWorkerRes = await adminAgent
      .patch(`/api/admin/workers/${newWorkerId}/verify`)
      .send({ decision: 'approved', facilityId: DEMO_FACILITY_ID })
    expect(approveWorkerRes.status).toBe(200)
    expect((await regWorkerAgent.get('/api/patients')).status).toBe(200)
  })

  it('supports facility registration, user list, monitoring counts, and filtered non-medical audit logs', async () => {
    const adminAgent = await loginAs('demo.admin', DEMO_ONLY_PASSWORDS.admin)
    const workerAgent = await loginAs('demo.worker.1', DEMO_ONLY_PASSWORDS.worker)
    const doctorAgent = await loginAs('demo.doctor.approved', DEMO_ONLY_PASSWORDS.doctor)

    // Register facility & check users list
    const facRes = await adminAgent.post('/api/admin/facilities').send({
      name: 'Demo Sub-Centre Gamma',
      facilityType: 'Sub-Centre (Demo)',
      locality: 'Demo Village Gamma',
    })
    expect(facRes.status).toBe(201)
    const facList = await adminAgent.get('/api/admin/facilities')
    expect(facList.status).toBe(200)
    expect(
      facList.body.facilities.some((f: { name: string }) => f.name === 'Demo Sub-Centre Gamma'),
    ).toBe(true)

    const usersRes = await adminAgent.get('/api/admin/users?role=doctor')
    expect(usersRes.status).toBe(200)
    expect(usersRes.body.disclaimer).toContain('Demo verification, not an official credential check')
    expect(usersRes.body.users.length).toBeGreaterThanOrEqual(2)

    // Create consultation, referral, and past-due follow-up for monitoring counts
    const consentId = crypto.randomUUID()
    await workerAgent.post('/api/consents').send({
      id: consentId,
      patientId: DEMO_PATIENT_IDS.patient1,
      consentVersion: 'v1.0',
      consentGiven: true,
      deviceId: 'worker-dev-1',
      clientCreatedAt: '2026-12-10T09:00:00Z',
    })
    const consultId = crypto.randomUUID()
    await workerAgent.post('/api/consultations').send({
      id: consultId,
      patientId: DEMO_PATIENT_IDS.patient1,
      consentId,
      chiefComplaintSummary: 'Monitoring count test secret complaint',
      deviceId: 'worker-dev-1',
      clientCreatedAt: '2026-12-12T08:00:00Z',
    })
    await doctorAgent.post(`/api/doctor/consultations/${consultId}/accept`).send({})
    await doctorAgent.post('/api/follow-ups').send({
      consultationRequestId: consultId,
      scheduledDate: '2024-02-01',
      instructions: 'Secret monitoring follow-up instructions',
    })

    const monitoringRes = await adminAgent.get('/api/admin/monitoring')
    expect(monitoringRes.status).toBe(200)
    expect(monitoringRes.body.consultations.pending).toBe(1)
    expect(monitoringRes.body.followUps.missedComputed).toBe(1)

    // Audit log filters: actor, action, date range; IDs & actions only, no medical text
    const today = new Date().toISOString().slice(0, 10)
    const auditRes = await adminAgent.get(
      `/api/admin/audit-logs?actorUserId=${DEMO_USER_IDS.admin}&action=FACILITY_CREATED&from=${today}&to=${today}`,
    )
    expect(auditRes.status).toBe(200)
    expect(auditRes.body.auditLogs).toHaveLength(1)
    expect(auditRes.body.auditLogs[0].action).toBe('FACILITY_CREATED')
    expect(auditRes.body.auditLogs[0]).not.toHaveProperty('metadataJson')

    const allAudit = await db.prisma.auditLog.findMany()
    const serialized = JSON.stringify(allAudit, (_k, v) =>
      typeof v === 'bigint' ? v.toString() : v,
    )
    expect(serialized).not.toContain('Monitoring count test secret complaint')
    expect(serialized).not.toContain('Secret monitoring follow-up instructions')
    expect(serialized).not.toContain('Simran Demo Patient')
  })
})

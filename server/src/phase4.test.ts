import bcrypt from 'bcryptjs'
import crypto from 'node:crypto'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from './app.js'
import { loadEnv } from './config/env.js'
import { createDatabaseClient, type DatabaseClient } from './db/prisma.js'
import { DEMO_ONLY_PASSWORDS, DEMO_PATIENT_IDS, seedDatabase } from './db/seedData.js'
import { loadTestEnv, resetTestDatabase } from './test/dbGuard.js'

describe('Phase 4 patient and health-worker APIs on ruralcare_test', () => {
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
      loginRateLimitMax: 50,
    })
  })

  beforeEach(async () => {
    await resetTestDatabase(db.prisma)
    await seedDatabase(db.prisma, 'test')
  })

  afterAll(async () => {
    await db.closeDatabase()
  })

  it('blocks patient A from reading patient B profile, consultations, and observations (403)', async () => {
    const workerAgent = request.agent(app)
    await workerAgent.post('/api/auth/login').send({
      username: 'demo.worker.1',
      password: DEMO_ONLY_PASSWORDS.worker,
    })

    const consentId = crypto.randomUUID()
    await workerAgent.post('/api/consents').send({
      id: consentId,
      patientId: DEMO_PATIENT_IDS.patient2,
      consentVersion: 'v1.0',
      consentGiven: true,
      noticeLanguage: 'en',
      deviceId: 'worker-dev-1',
      clientCreatedAt: new Date().toISOString(),
    })

    const consultId = crypto.randomUUID()
    await workerAgent.post('/api/consultations').send({
      id: consultId,
      patientId: DEMO_PATIENT_IDS.patient2,
      consentId,
      chiefComplaintSummary: 'Cough for two days',
      deviceId: 'worker-dev-1',
      clientCreatedAt: new Date().toISOString(),
      initialObservations: [
        {
          id: crypto.randomUUID(),
          observationType: 'heart_rate_bpm',
          value: { bpm: 88, unit: 'bpm' },
        },
      ],
    })

    const patientAAgent = request.agent(app)
    await patientAAgent.post('/api/auth/login').send({
      username: 'demo.patient.1',
      password: DEMO_ONLY_PASSWORDS.patient,
    })

    expect((await patientAAgent.get(`/api/patients/${DEMO_PATIENT_IDS.patient2}`)).status).toBe(403)
    expect(
      (await patientAAgent.get(`/api/consultations?patientId=${DEMO_PATIENT_IDS.patient2}`))
        .status,
    ).toBe(403)
    expect(
      (await patientAAgent.get(`/api/observations?patientId=${DEMO_PATIENT_IDS.patient2}`))
        .status,
    ).toBe(403)

    // Own record is allowed
    expect((await patientAAgent.get(`/api/patients/${DEMO_PATIENT_IDS.patient1}`)).status).toBe(200)
  })

  it('scopes health-worker patient search and read to their own facility_id', async () => {
    const otherFacilityId = crypto.randomUUID()
    await db.prisma.facility.create({
      data: {
        id: otherFacilityId,
        name: 'Demo Sub-Centre Beta',
        facilityType: 'Sub-Centre (Demo)',
        locality: 'Other Demo Locality',
        isDemo: true,
      },
    })

    const otherHash = await bcrypt.hash('demo-worker-beta-123', 10)
    await db.prisma.user.create({
      data: {
        id: crypto.randomUUID(),
        username: 'demo.worker.beta',
        passwordHash: otherHash,
        role: 'health_worker',
        approvalStatus: 'approved',
        displayName: 'Beta Demo Worker',
        facilityId: otherFacilityId,
      },
    })

    const betaAgent = request.agent(app)
    await betaAgent.post('/api/auth/login').send({
      username: 'demo.worker.beta',
      password: 'demo-worker-beta-123',
    })

    const searchRes = await betaAgent.get('/api/patients')
    expect(searchRes.status).toBe(200)
    expect(searchRes.body.patients).toEqual([])

    const readAlphaRes = await betaAgent.get(`/api/patients/${DEMO_PATIENT_IDS.patient1}`)
    expect(readAlphaRes.status).toBe(403)
  })

  it('links self-registration to authenticated patient only and blocks claiming existing profile', async () => {
    const newPatientAgent = request.agent(app)
    await newPatientAgent.post('/api/auth/register').send({
      username: 'self.patient.demo',
      password: 'demo-self-password-123',
      displayName: 'Self Demo Patient',
      role: 'patient',
    })

    // Cannot claim existing patient ID
    const claimAttempt = await newPatientAgent.post('/api/patients').send({
      id: DEMO_PATIENT_IDS.patient1,
      fullName: 'Claimed Name',
      ageYears: 30,
      sex: 'female',
      villageLocality: 'Demo Ward',
      deviceId: 'patient-dev-1',
      clientCreatedAt: new Date().toISOString(),
    })
    expect(claimAttempt.status).toBe(409)

    // Can create own linked profile once
    const ownId = crypto.randomUUID()
    const createOwn = await newPatientAgent.post('/api/patients').send({
      id: ownId,
      fullName: 'Self Demo Patient',
      ageYears: 29,
      sex: 'female',
      villageLocality: 'Demo Ward 9',
      deviceId: 'patient-dev-1',
      clientCreatedAt: new Date().toISOString(),
    })
    expect(createOwn.status).toBe(201)
    expect(createOwn.body.patient.id).toBe(ownId)

    // Cannot create a second profile
    const duplicateSelf = await newPatientAgent.post('/api/patients').send({
      id: crypto.randomUUID(),
      fullName: 'Second Profile',
      ageYears: 29,
      sex: 'female',
      villageLocality: 'Demo Ward 9',
      deviceId: 'patient-dev-1',
      clientCreatedAt: new Date().toISOString(),
    })
    expect(duplicateSelf.status).toBe(409)
  })

  it('rejects consultation without valid same-patient consent or after consent is withdrawn', async () => {
    const workerAgent = request.agent(app)
    await workerAgent.post('/api/auth/login').send({
      username: 'demo.worker.1',
      password: DEMO_ONLY_PASSWORDS.worker,
    })

    // Consent belonging to patient 2
    const patient2ConsentId = crypto.randomUUID()
    await workerAgent.post('/api/consents').send({
      id: patient2ConsentId,
      patientId: DEMO_PATIENT_IDS.patient2,
      consentVersion: 'v1.0',
      consentGiven: true,
      deviceId: 'dev-1',
      clientCreatedAt: new Date().toISOString(),
    })

    const crossConsentRes = await workerAgent.post('/api/consultations').send({
      id: crypto.randomUUID(),
      patientId: DEMO_PATIENT_IDS.patient1,
      consentId: patient2ConsentId,
      chiefComplaintSummary: 'Fever since yesterday',
      deviceId: 'dev-1',
      clientCreatedAt: new Date().toISOString(),
    })
    expect(crossConsentRes.status).toBe(422)

    // Valid consent for patient 1, then withdrawn later
    const t1 = new Date('2026-12-12T08:00:00Z').toISOString()
    const t2 = new Date('2026-12-12T08:05:00Z').toISOString()
    const patient1ConsentId = crypto.randomUUID()
    await workerAgent.post('/api/consents').send({
      id: patient1ConsentId,
      patientId: DEMO_PATIENT_IDS.patient1,
      consentVersion: 'v1.0',
      consentGiven: true,
      deviceId: 'dev-1',
      clientCreatedAt: t1,
    })
    await workerAgent.post('/api/consents').send({
      id: crypto.randomUUID(),
      patientId: DEMO_PATIENT_IDS.patient1,
      consentVersion: 'v1.0',
      consentGiven: false,
      deviceId: 'dev-1',
      clientCreatedAt: t2,
    })

    const withdrawnRes = await workerAgent.post('/api/consultations').send({
      id: crypto.randomUUID(),
      patientId: DEMO_PATIENT_IDS.patient1,
      consentId: patient1ConsentId,
      chiefComplaintSummary: 'Fever since yesterday',
      deviceId: 'dev-1',
      clientCreatedAt: new Date().toISOString(),
    })
    expect(withdrawnRes.status).toBe(422)
    expect(withdrawnRes.body.error.code).toBe('CONSENT_WITHDRAWN')
  })

  it('replays identical consultation idempotently and returns 409 without overwriting on payload mismatch', async () => {
    const workerAgent = request.agent(app)
    await workerAgent.post('/api/auth/login').send({
      username: 'demo.worker.1',
      password: DEMO_ONLY_PASSWORDS.worker,
    })

    const consentId = crypto.randomUUID()
    await workerAgent.post('/api/consents').send({
      id: consentId,
      patientId: DEMO_PATIENT_IDS.patient1,
      consentVersion: 'v1.0',
      consentGiven: true,
      deviceId: 'dev-1',
      clientCreatedAt: new Date().toISOString(),
    })

    const consultId = crypto.randomUUID()
    const basePayload = {
      id: consultId,
      patientId: DEMO_PATIENT_IDS.patient1,
      consentId,
      chiefComplaintSummary: 'Mild headache for two days',
      emergencyFlag: false,
      simulatedAttachments: [
        { filename: 'demo-lab.pdf', type: 'application/pdf', size: 2048, simulated: true },
      ],
      deviceId: 'dev-1',
      clientCreatedAt: new Date().toISOString(),
    }

    const first = await workerAgent.post('/api/consultations').send(basePayload)
    expect(first.status).toBe(201)
    expect(first.body.idempotentReplay).toBe(false)

    const replaySame = await workerAgent.post('/api/consultations').send(basePayload)
    expect(replaySame.status).toBe(200)
    expect(replaySame.body.idempotentReplay).toBe(true)
    expect(replaySame.body.consultation.chiefComplaintSummary).toBe('Mild headache for two days')

    const replayModified = await workerAgent.post('/api/consultations').send({
      ...basePayload,
      chiefComplaintSummary: 'Tampered different complaint',
    })
    expect(replayModified.status).toBe(409)
    expect(replayModified.body.consultation.chiefComplaintSummary).toBe('Mild headache for two days')

    const syncEventCount = await db.prisma.syncEvent.count({
      where: { idempotencyKey: consultId },
    })
    expect(syncEventCount).toBe(1)
  })

  it('enforces supersedesObservationId same patient and same observationType without clinical thresholds', async () => {
    const workerAgent = request.agent(app)
    await workerAgent.post('/api/auth/login').send({
      username: 'demo.worker.1',
      password: DEMO_ONLY_PASSWORDS.worker,
    })

    const consentId = crypto.randomUUID()
    await workerAgent.post('/api/consents').send({
      id: consentId,
      patientId: DEMO_PATIENT_IDS.patient1,
      consentVersion: 'v1.0',
      consentGiven: true,
      deviceId: 'dev-1',
      clientCreatedAt: new Date().toISOString(),
    })

    const consultId = crypto.randomUUID()
    const obsBpId = crypto.randomUUID()
    await workerAgent.post('/api/consultations').send({
      id: consultId,
      patientId: DEMO_PATIENT_IDS.patient1,
      consentId,
      chiefComplaintSummary: 'Dizziness',
      emergencyFlag: false,
      deviceId: 'dev-1',
      clientCreatedAt: new Date().toISOString(),
      initialObservations: [
        {
          id: obsBpId,
          observationType: 'blood_pressure',
          value: { systolic: 120, diastolic: 80, unit: 'mmHg' },
        },
      ],
    })

    // Mismatched observationType must be rejected
    const wrongTypeRes = await workerAgent.post('/api/observations').send({
      id: crypto.randomUUID(),
      patientId: DEMO_PATIENT_IDS.patient1,
      consultationRequestId: consultId,
      observationType: 'temperature_c',
      value: { celsius: 38.2, unit: 'C' },
      supersedesObservationId: obsBpId,
      deviceId: 'dev-1',
      clientCreatedAt: new Date().toISOString(),
    })
    expect(wrongTypeRes.status).toBe(400)

    // Same patient and same observationType succeeds as new append-only row
    const correctionRes = await workerAgent.post('/api/observations').send({
      id: crypto.randomUUID(),
      patientId: DEMO_PATIENT_IDS.patient1,
      consultationRequestId: consultId,
      observationType: 'blood_pressure',
      value: { systolic: 132, diastolic: 84, unit: 'mmHg' },
      supersedesObservationId: obsBpId,
      deviceId: 'dev-1',
      clientCreatedAt: new Date().toISOString(),
    })
    expect(correctionRes.status).toBe(201)
    expect(correctionRes.body.observation.supersedesObservationId).toBe(obsBpId)
    expect(correctionRes.body.observation).not.toHaveProperty('isAbnormal')
  })

  it('writes non-medical audit logs for patient access, consent, and observation without names or clinical data', async () => {
    const workerAgent = request.agent(app)
    await workerAgent.post('/api/auth/login').send({
      username: 'demo.worker.1',
      password: DEMO_ONLY_PASSWORDS.worker,
    })

    await workerAgent.get(`/api/patients/${DEMO_PATIENT_IDS.patient1}`)

    const consentId = crypto.randomUUID()
    await workerAgent.post('/api/consents').send({
      id: consentId,
      patientId: DEMO_PATIENT_IDS.patient1,
      consentVersion: 'v1.0',
      consentGiven: true,
      deviceId: 'dev-1',
      clientCreatedAt: new Date().toISOString(),
    })

    const consultId = crypto.randomUUID()
    await workerAgent.post('/api/consultations').send({
      id: consultId,
      patientId: DEMO_PATIENT_IDS.patient1,
      consentId,
      chiefComplaintSummary: 'Secret symptom complaint text',
      deviceId: 'dev-1',
      clientCreatedAt: new Date().toISOString(),
    })

    await workerAgent.post('/api/observations').send({
      id: crypto.randomUUID(),
      patientId: DEMO_PATIENT_IDS.patient1,
      consultationRequestId: consultId,
      observationType: 'symptoms',
      value: { tags: ['fever'], durationDays: 2, notes: 'Private clinical note' },
      deviceId: 'dev-1',
      clientCreatedAt: new Date().toISOString(),
    })

    const logs = await db.prisma.auditLog.findMany({
      where: {
        action: {
          in: ['PATIENT_ACCESSED', 'CONSENT_RECORDED', 'OBSERVATION_RECORDED'],
        },
      },
    })

    expect(logs.length).toBe(3)
    const serialized = JSON.stringify(logs, (_key, value) =>
      typeof value === 'bigint' ? value.toString() : value,
    )
    expect(serialized).not.toContain('Simran Demo Patient')
    expect(serialized).not.toContain('Secret symptom complaint text')
    expect(serialized).not.toContain('Private clinical note')
    expect(serialized).not.toContain('fever')
    expect(serialized).not.toContain('valueJson')
  })
})

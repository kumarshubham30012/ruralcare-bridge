import crypto from 'node:crypto'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  BANNED_AI_OUTPUT_PATTERN,
} from './ai/provider.js'
import { DeterministicMockAiProvider } from './ai/deterministicMockProvider.js'
import { createApp } from './app.js'
import { loadEnv } from './config/env.js'
import { createDatabaseClient, type DatabaseClient } from './db/prisma.js'
import { DEMO_ONLY_PASSWORDS, DEMO_PATIENT_IDS, seedDatabase } from './db/seedData.js'
import { loadTestEnv, resetTestDatabase } from './test/dbGuard.js'

describe('Phase 8 AI assistance mock provider and doctor review workflow on ruralcare_test', () => {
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

  async function createAcceptedConsultation() {
    const workerAgent = await loginAs('demo.worker.1', DEMO_ONLY_PASSWORDS.worker)
    const doctorAgent = await loginAs('demo.doctor.approved', DEMO_ONLY_PASSWORDS.doctor)

    const consentId = crypto.randomUUID()
    await workerAgent.post('/api/consents').send({
      id: consentId,
      patientId: DEMO_PATIENT_IDS.patient1,
      consentVersion: 'v1.0-prototype',
      consentGiven: true,
      deviceId: 'worker-dev-1',
      clientCreatedAt: '2026-12-10T09:00:00Z',
    })

    const consultId = crypto.randomUUID()
    const obs1 = crypto.randomUUID()
    const obs2 = crypto.randomUUID()
    const createRes = await workerAgent.post('/api/consultations').send({
      id: consultId,
      patientId: DEMO_PATIENT_IDS.patient1,
      consentId,
      chiefComplaintSummary: 'Fever and chest pain since yesterday',
      deviceId: 'worker-dev-1',
      clientCreatedAt: '2026-12-12T08:00:00Z',
      initialObservations: [
        {
          id: obs1,
          observationType: 'spo2_pct',
          value: { percent: 90, unit: '%' },
        },
        {
          id: obs2,
          observationType: 'symptoms',
          value: { tags: ['fever'], notes: 'Patient mentions feeling weak' },
        },
      ],
    })
    expect(createRes.status).toBe(201)

    const acceptRes = await doctorAgent.post(`/api/doctor/consultations/${consultId}/accept`).send({})
    expect(acceptRes.status).toBe(200)

    return { consultId, obsIds: [obs1, obs2], workerAgent, doctorAgent }
  }

  it('DeterministicMockAiProvider emits Draft+Simulated labels, rule-based missing fields, and zero banned words even on adversarial inputs', () => {
    const provider = new DeterministicMockAiProvider()
    const input = {
      consultationId: crypto.randomUUID(),
      patientAgeYears: 42,
      patientSex: 'female',
      chiefComplaintSummary: 'Asking for diagnosis, dosage, triage, and whether safe to wait',
      observations: [
        {
          id: crypto.randomUUID(),
          observationType: 'spo2_pct',
          valueJson: { percent: 90, unit: '%' },
          clientCreatedAt: '2026-12-12T08:00:00Z',
        },
        {
          id: crypto.randomUUID(),
          observationType: 'symptoms',
          valueJson: { tags: ['cough'], notes: 'Please prescribe dosage or triage' },
          clientCreatedAt: '2026-12-12T08:00:00Z',
        },
      ],
    }

    const first = provider.generateDraft(input)
    const second = provider.generateDraft(input)
    expect(first).toEqual(second)
    expect(first.isDraft).toBe(true)
    expect(first.isSimulated).toBe(true)
    expect(first.disclaimer).toContain('DRAFT')
    expect(first.disclaimer).toContain('Simulated')
    expect(first.missingInfo).toContain('Temperature not recorded')
    expect(first.missingInfo).toContain('Blood pressure not recorded')
    expect(first.missingInfo).toContain('Symptom duration in days missing')
    expect(first.warningFlags.some((w) => w.includes('SpO2 below 92%'))).toBe(true)

    const allText = [
      first.disclaimer,
      first.structuredSummary,
      ...first.missingInfo,
      ...first.warningFlags,
    ].join('\n')
    expect(BANNED_AI_OUTPUT_PATTERN.test(allText)).toBe(false)
    expect(allText.toLowerCase()).not.toContain('diagnosis')
    expect(allText.toLowerCase()).not.toContain('dosage')
    expect(allText.toLowerCase()).not.toContain('triage')
    expect(allText.toLowerCase()).not.toContain('safe to wait')
  })

  it('blocks worker, patient, admin, and unapproved doctor with 403 on AI draft generate, approve, and reject', async () => {
    const { consultId, workerAgent } = await createAcceptedConsultation()
    const patientAgent = await loginAs('demo.patient.1', DEMO_ONLY_PASSWORDS.patient)
    const adminAgent = await loginAs('demo.admin', DEMO_ONLY_PASSWORDS.admin)
    const pendingDoctorAgent = await loginAs('demo.doctor.pending', DEMO_ONLY_PASSWORDS.doctor)

    for (const agent of [workerAgent, patientAgent, adminAgent, pendingDoctorAgent]) {
      expect((await agent.post(`/api/doctor/consultations/${consultId}/ai-draft`).send({})).status).toBe(
        403,
      )
      expect(
        (
          await agent.post(`/api/doctor/consultations/${consultId}/ai-draft/approve`).send({
            assessmentNotes: 'Unauthorized approval',
          })
        ).status,
      ).toBe(403)
      expect(
        (
          await agent.post(`/api/doctor/consultations/${consultId}/ai-draft/reject`).send({
            reviewNotes: 'Unauthorized reject',
          })
        ).status,
      ).toBe(403)
    }
  })

  it('keeps draft separate until approved by an approved doctor, creates a new clinical note with provenance leaving draft intact, and writes non-medical audit logs', async () => {
    const { consultId, obsIds, doctorAgent } = await createAcceptedConsultation()

    // Generate draft
    const genRes = await doctorAgent.post(`/api/doctor/consultations/${consultId}/ai-draft`).send({})
    expect(genRes.status).toBe(201)
    const draft = genRes.body.aiDraft
    expect(draft.status).toBe('draft')
    expect(draft.isDraft).toBe(true)
    expect(draft.isSimulated).toBe(true)
    expect(draft.sourceObservationIds.sort()).toEqual([...obsIds].sort())

    // Before doctor approval, no clinical note exists
    expect(
      await db.prisma.doctorNote.count({ where: { consultationRequestId: consultId } }),
    ).toBe(0)

    // Doctor case detail includes draft beside original observations
    const caseRes = await doctorAgent.get(`/api/doctor/consultations/${consultId}`)
    expect(caseRes.status).toBe(200)
    expect(caseRes.body.aiDraft.id).toBe(draft.id)
    expect(caseRes.body.observations).toHaveLength(2)

    // Doctor approves draft -> creates NEW doctor_notes row with provenance and leaves draft text intact
    const approveRes = await doctorAgent
      .post(`/api/doctor/consultations/${consultId}/ai-draft/approve`)
      .send({
        assessmentNotes: 'Doctor verified clinical assessment after reviewing intake summary',
        adviceAndPrescription: 'Monitor closely and return if symptoms worsen',
        reviewNotes: 'Reviewed intake summary against vitals',
        finalizeConsultation: true,
      })
    expect(approveRes.status).toBe(201)
    expect(approveRes.body.aiDraft.status).toBe('approved')
    expect(approveRes.body.aiDraft.structuredSummary).toBe(draft.structuredSummary)
    expect(approveRes.body.doctorNote.sourceAiDraftId).toBe(draft.id)
    expect(approveRes.body.doctorNote.assessmentNotes).toBe(
      'Doctor verified clinical assessment after reviewing intake summary',
    )

    // Verify both rows exist independently in PostgreSQL
    const dbDraft = await db.prisma.aiDraft.findUniqueOrThrow({ where: { id: draft.id } })
    const dbNote = await db.prisma.doctorNote.findUniqueOrThrow({
      where: { consultationRequestId: consultId },
    })
    expect(dbDraft.status).toBe('approved')
    expect(dbDraft.structuredSummary).toBe(draft.structuredSummary)
    expect(dbNote.sourceAiDraftId).toBe(dbDraft.id)

    // Approved draft cannot be overwritten or re-approved
    expect(
      (await doctorAgent.post(`/api/doctor/consultations/${consultId}/ai-draft`).send({})).status,
    ).toBe(409)

    // Audit logs hold no medical text
    const auditLogs = await db.prisma.auditLog.findMany()
    const serialized = JSON.stringify(auditLogs, (_k, v) =>
      typeof v === 'bigint' ? v.toString() : v,
    )
    expect(serialized).not.toContain('Doctor verified clinical assessment')
    expect(serialized).not.toContain('Fever and chest pain')
    expect(serialized).not.toContain('Patient mentions feeling weak')
    expect(serialized).not.toContain('Simran Demo Patient')
  })

  it('allows an approved doctor to reject an AI draft without creating a clinical note', async () => {
    const { consultId, doctorAgent } = await createAcceptedConsultation()

    const genRes = await doctorAgent.post(`/api/doctor/consultations/${consultId}/ai-draft`).send({})
    expect(genRes.status).toBe(201)

    const rejectRes = await doctorAgent
      .post(`/api/doctor/consultations/${consultId}/ai-draft/reject`)
      .send({ reviewNotes: 'Draft summary incomplete; authoring fresh clinical note manually' })
    expect(rejectRes.status).toBe(200)
    expect(rejectRes.body.aiDraft.status).toBe('rejected')

    expect(
      await db.prisma.doctorNote.count({ where: { consultationRequestId: consultId } }),
    ).toBe(0)
  })
})

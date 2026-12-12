import bcrypt from 'bcryptjs'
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

describe('Phase 5 doctor module APIs on ruralcare_test', () => {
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

  async function seedConsultation(options?: {
    patientId?: string
    chiefComplaint?: string
    networkHint?: 'offline' | 'slow' | 'good'
    withPriorHistory?: boolean
  }) {
    const patientId = options?.patientId ?? DEMO_PATIENT_IDS.patient1
    const workerAgent = await loginAs('demo.worker.1', DEMO_ONLY_PASSWORDS.worker)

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

    if (options?.withPriorHistory) {
      const priorConsultId = crypto.randomUUID()
      await workerAgent.post('/api/consultations').send({
        id: priorConsultId,
        patientId,
        consentId,
        chiefComplaintSummary: 'Prior demo visit headache',
        emergencyFlag: false,
        clientNetworkHint: 'good',
        deviceId: 'worker-dev-1',
        clientCreatedAt: '2026-12-10T09:10:00Z',
        initialObservations: [
          {
            id: crypto.randomUUID(),
            observationType: 'temperature_c',
            value: { celsius: 37.1, unit: 'C' },
          },
        ],
      })
    }

    const consultId = crypto.randomUUID()
    const createRes = await workerAgent.post('/api/consultations').send({
      id: consultId,
      patientId,
      consentId,
      chiefComplaintSummary: options?.chiefComplaint ?? 'Fever and cough since two days',
      emergencyFlag: false,
      clientNetworkHint: options?.networkHint ?? 'slow',
      simulatedAttachments: [
        { filename: 'demo-thermometer-photo.jpg', type: 'image/jpeg', size: 1024, simulated: true },
      ],
      deviceId: 'worker-dev-1',
      clientCreatedAt: '2026-12-12T08:00:00Z',
      initialObservations: [
        {
          id: crypto.randomUUID(),
          observationType: 'symptoms',
          value: { tags: ['fever', 'cough'], durationDays: 2, notes: 'Worker intake observation' },
        },
        {
          id: crypto.randomUUID(),
          observationType: 'blood_pressure',
          value: { systolic: 118, diastolic: 76, unit: 'mmHg' },
        },
      ],
    })
    expect(createRes.status).toBe(201)
    return consultId
  }

  it('blocks worker, patient, and unapproved doctor with 403 on doctor queue, notes, prescriptions, and availability', async () => {
    const consultId = await seedConsultation()

    const workerAgent = await loginAs('demo.worker.1', DEMO_ONLY_PASSWORDS.worker)
    const patientAgent = await loginAs('demo.patient.1', DEMO_ONLY_PASSWORDS.patient)
    const unapprovedDoctorAgent = await loginAs('demo.doctor.pending', DEMO_ONLY_PASSWORDS.doctor)

    for (const agent of [workerAgent, patientAgent, unapprovedDoctorAgent]) {
      expect((await agent.get('/api/doctor/queue')).status).toBe(403)
      expect((await agent.get('/api/doctor/availability')).status).toBe(403)
      expect(
        (await agent.patch('/api/doctor/availability').send({ availabilityStatus: 'busy' })).status,
      ).toBe(403)
      expect((await agent.post(`/api/doctor/consultations/${consultId}/accept`).send({})).status).toBe(
        403,
      )
      expect(
        (
          await agent.post(`/api/doctor/consultations/${consultId}/reject`).send({
            reason: 'Not authorized',
          })
        ).status,
      ).toBe(403)
      expect(
        (
          await agent.post(`/api/doctor/consultations/${consultId}/notes`).send({
            assessmentNotes: 'Unauthorized clinical assessment text',
          })
        ).status,
      ).toBe(403)
      expect(
        (
          await agent.post(`/api/doctor/consultations/${consultId}/prescription`).send({
            medications: [
              {
                medicationName: 'Demo Tablet',
                strengthText: '100mg',
                instructionsText: 'Demo instruction',
                durationText: '3 days',
              },
            ],
            generalAdvice: 'Rest',
          })
        ).status,
      ).toBe(403)
    }
  })

  it('supports doctor queue, accept/reject, patient history view, mode choice despite slow hint, simulated session status, and availability', async () => {
    const consultId = await seedConsultation({ networkHint: 'offline', withPriorHistory: true })
    const rejectConsultId = await seedConsultation({
      patientId: DEMO_PATIENT_IDS.patient2,
      chiefComplaint: 'Duplicate demo request',
    })

    const doctorAgent = await loginAs('demo.doctor.approved', DEMO_ONLY_PASSWORDS.doctor)

    // Availability get and update
    const availGet = await doctorAgent.get('/api/doctor/availability')
    expect(availGet.status).toBe(200)
    expect(availGet.body.availabilityStatus).toBe('available')

    const availPatch = await doctorAgent
      .patch('/api/doctor/availability')
      .send({ availabilityStatus: 'busy' })
    expect(availPatch.status).toBe(200)
    expect(availPatch.body.availabilityStatus).toBe('busy')

    // Queue lists pending requests
    const queueRes = await doctorAgent.get('/api/doctor/queue?status=awaiting_doctor_review')
    expect(queueRes.status).toBe(200)
    expect(queueRes.body.queue.some((item: { id: string }) => item.id === consultId)).toBe(true)

    // Case detail returns history, symptoms, observations, attachments, and no AI draft
    const detailBefore = await doctorAgent.get(`/api/doctor/consultations/${consultId}`)
    expect(detailBefore.status).toBe(200)
    expect(detailBefore.body.patient.fullName).toBe('Simran Demo Patient')
    expect(detailBefore.body.observations.length).toBe(2)
    expect(detailBefore.body.patientHistory.length).toBe(1)
    expect(detailBefore.body.consultation.simulatedAttachments).toHaveLength(1)
    expect(detailBefore.body.consultation.clientNetworkHint).toBe('offline')
    expect(detailBefore.body).not.toHaveProperty('aiDraft')

    // Reject second consultation
    const rejectRes = await doctorAgent
      .post(`/api/doctor/consultations/${rejectConsultId}/reject`)
      .send({ reason: 'Duplicate request in demo queue' })
    expect(rejectRes.status).toBe(200)
    expect(rejectRes.body.consultation.status).toBe('cancelled')

    // Accept primary consultation
    const acceptRes = await doctorAgent.post(`/api/doctor/consultations/${consultId}/accept`).send({})
    expect(acceptRes.status).toBe(200)
    expect(acceptRes.body.consultation.status).toBe('in_consultation')

    // Doctor chooses video even though network hint is 'offline' (informational only)
    const modeRes = await doctorAgent
      .patch(`/api/doctor/consultations/${consultId}/mode`)
      .send({ selectedMode: 'video' })
    expect(modeRes.status).toBe(200)
    expect(modeRes.body.consultation.selectedMode).toBe('video')

    // Simulated session status transitions + message
    const sessionRes = await doctorAgent
      .patch(`/api/doctor/consultations/${consultId}/session-status`)
      .send({ simulatedSessionStatus: 'simulated_connected' })
    expect(sessionRes.status).toBe(200)
    expect(sessionRes.body.simulatedLabel).toContain('SIMULATED')
    expect(sessionRes.body.consultation.simulatedSessionStatus).toBe('simulated_connected')

    const msgRes = await doctorAgent.post(`/api/doctor/consultations/${consultId}/messages`).send({
      id: crypto.randomUUID(),
      messageText: 'Simulated session check-in message',
      clientCreatedAt: new Date().toISOString(),
    })
    expect(msgRes.status).toBe(201)
    expect(msgRes.body.message.isSimulatedContext).toBe(true)
  })

  it('enforces doctor note ownership (non-owner doctor gets 403), stores notes/prescriptions separately, and writes non-medical audit logs', async () => {
    const consultId = await seedConsultation()

    // Create a second verified doctor
    const doctorBId = crypto.randomUUID()
    const doctorBHash = await bcrypt.hash(DEMO_ONLY_PASSWORDS.doctor, 10)
    await db.prisma.user.create({
      data: {
        id: doctorBId,
        username: 'demo.doctor.b',
        passwordHash: doctorBHash,
        role: 'doctor',
        approvalStatus: 'approved',
        displayName: 'Dr. Second Demo',
        facilityId: DEMO_FACILITY_ID,
      },
    })
    await db.prisma.doctorProfile.create({
      data: {
        userId: doctorBId,
        fullName: 'Dr. Second Demo',
        qualification: 'MBBS (Fictional Demo)',
        registrationNumber: 'DEMO-PB-0099',
        registrationCouncil: 'Demo Medical Council (Fictional)',
        verificationStatus: 'verified',
        isDemoCredential: true,
      },
    })

    const doctorAAgent = await loginAs('demo.doctor.approved', DEMO_ONLY_PASSWORDS.doctor)
    const doctorBAgent = await loginAs('demo.doctor.b', DEMO_ONLY_PASSWORDS.doctor)

    expect((await doctorAAgent.post(`/api/doctor/consultations/${consultId}/accept`).send({})).status).toBe(
      200,
    )

    // Doctor A creates clinical note & demo prescription
    const noteRes = await doctorAAgent.post(`/api/doctor/consultations/${consultId}/notes`).send({
      assessmentNotes: 'Confidential clinical assessment: mild viral fever symptoms',
      adviceAndPrescription: 'Hydration and rest',
      finalizeConsultation: false,
    })
    expect(noteRes.status).toBe(201)
    expect(noteRes.body.doctorNote.doctorId).toBe(DEMO_USER_IDS.doctorApproved)

    const rxRes = await doctorAAgent
      .post(`/api/doctor/consultations/${consultId}/prescription`)
      .send({
        medications: [
          {
            medicationName: 'Fictional Demo Paracetamol',
            strengthText: '500mg (doctor entered)',
            instructionsText: 'After meal if fever persists',
            durationText: '2 days',
          },
        ],
        generalAdvice: 'Seek in-person care if symptoms worsen',
      })
    expect(rxRes.status).toBe(201)
    expect(rxRes.body.demoPrescription.isDemo).toBe(true)
    expect(rxRes.body.demoPrescription.demoLabel).toContain('DEMO')

    // Non-owner Doctor B cannot edit or overwrite Doctor A's note or prescription
    const editNoteByB = await doctorBAgent.patch(`/api/doctor/consultations/${consultId}/notes`).send({
      assessmentNotes: 'Tampered note by Doctor B',
      adviceAndPrescription: 'Tampered advice',
    })
    expect(editNoteByB.status).toBe(403)

    const createNoteByB = await doctorBAgent.post(`/api/doctor/consultations/${consultId}/notes`).send({
      assessmentNotes: 'Overwrite note by Doctor B',
      adviceAndPrescription: 'Overwrite advice',
    })
    expect(createNoteByB.status).toBe(403)

    const editRxByB = await doctorBAgent
      .patch(`/api/doctor/consultations/${consultId}/prescription`)
      .send({
        medications: [
          {
            medicationName: 'Tampered Med',
            strengthText: '10mg',
            instructionsText: 'Tampered',
            durationText: '1 day',
          },
        ],
      })
    expect(editRxByB.status).toBe(403)

    // Stored separately from observations and AI drafts
    const obsCount = await db.prisma.clinicalObservation.count({
      where: { consultationRequestId: consultId },
    })
    const aiDraftCount = await db.prisma.aiDraft.count({
      where: { consultationRequestId: consultId },
    })
    const noteCount = await db.prisma.doctorNote.count({
      where: { consultationRequestId: consultId },
    })
    expect(obsCount).toBe(2)
    expect(aiDraftCount).toBe(0)
    expect(noteCount).toBe(1)

    // Audit entries contain NO medical text, patient names, notes, or medication names
    const auditLogs = await db.prisma.auditLog.findMany()
    const serializedAudit = JSON.stringify(auditLogs, (_k, v) =>
      typeof v === 'bigint' ? v.toString() : v,
    )
    expect(serializedAudit).not.toContain('Confidential clinical assessment')
    expect(serializedAudit).not.toContain('Fictional Demo Paracetamol')
    expect(serializedAudit).not.toContain('Hydration and rest')
    expect(serializedAudit).not.toContain('Fever and cough')
    expect(serializedAudit).not.toContain('Simran Demo Patient')
    expect(serializedAudit).not.toContain('Worker intake observation')
  })

  it('rejects non-strict or invalid Zod payloads across doctor endpoints', async () => {
    const consultId = await seedConsultation()
    const doctorAgent = await loginAs('demo.doctor.approved', DEMO_ONLY_PASSWORDS.doctor)

    expect(
      (
        await doctorAgent
          .patch('/api/doctor/availability')
          .send({ availabilityStatus: 'on_vacation' })
      ).status,
    ).toBe(400)

    expect(
      (
        await doctorAgent
          .post(`/api/doctor/consultations/${consultId}/reject`)
          .send({ reason: 'no' })
      ).status,
    ).toBe(400)

    expect((await doctorAgent.post(`/api/doctor/consultations/${consultId}/accept`).send({})).status).toBe(
      200,
    )

    expect(
      (
        await doctorAgent
          .patch(`/api/doctor/consultations/${consultId}/mode`)
          .send({ selectedMode: 'telepathy' })
      ).status,
    ).toBe(400)

    expect(
      (
        await doctorAgent.post(`/api/doctor/consultations/${consultId}/prescription`).send({
          medications: [],
        })
      ).status,
    ).toBe(400)
  })
})

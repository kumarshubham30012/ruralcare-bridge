import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from './app.js'
import { loadEnv } from './config/env.js'
import { createDatabaseClient, type DatabaseClient } from './db/prisma.js'
import { DEMO_ONLY_PASSWORDS, DEMO_USER_IDS, seedDatabase } from './db/seedData.js'
import { recordAuditLog } from './services/audit.js'
import { loadTestEnv, resetTestDatabase } from './test/dbGuard.js'

describe('Phase 3 auth, RBAC, rate limiting, and audit on ruralcare_test', () => {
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
      loginRateLimitMax: 25,
    })
  })

  beforeEach(async () => {
    await resetTestDatabase(db.prisma)
    await seedDatabase(db.prisma, 'test')
  })

  afterAll(async () => {
    await db.closeDatabase()
  })

  it('rejects unauthenticated requests to /api/auth/me and protected role endpoints', async () => {
    const meRes = await request(app).get('/api/auth/me')
    expect(meRes.status).toBe(401)

    const workerRes = await request(app).get('/api/roles/worker/access')
    expect(workerRes.status).toBe(401)

    const doctorRes = await request(app).get('/api/roles/doctor/access')
    expect(doctorRes.status).toBe(401)
  })

  it('sets httpOnly sameSite cookie on login, verifies /me, and clears on logout', async () => {
    const agent = request.agent(app)
    const loginRes = await agent.post('/api/auth/login').send({
      username: 'demo.worker.1',
      password: DEMO_ONLY_PASSWORDS.worker,
    })

    expect(loginRes.status).toBe(200)
    expect(loginRes.body.user.role).toBe('health_worker')
    const setCookieHeader = loginRes.headers['set-cookie']?.[0] ?? ''
    expect(setCookieHeader).toContain('HttpOnly')
    expect(setCookieHeader).toContain('SameSite=Lax')

    const meRes = await agent.get('/api/auth/me')
    expect(meRes.status).toBe(200)
    expect(meRes.body.user.username).toBe('demo.worker.1')

    const logoutRes = await agent.post('/api/auth/logout')
    expect(logoutRes.status).toBe(200)

    const meAfterLogout = await agent.get('/api/auth/me')
    expect(meAfterLogout.status).toBe(401)
  })

  it('returns identical 401 error for unknown user and wrong password, and applies temporary lockout', async () => {
    const unknownRes = await request(app).post('/api/auth/login').send({
      username: 'nonexistent.user',
      password: 'wrong-password-123',
    })
    const wrongPassRes = await request(app).post('/api/auth/login').send({
      username: 'demo.patient.1',
      password: 'wrong-password-123',
    })

    expect(unknownRes.status).toBe(401)
    expect(wrongPassRes.status).toBe(401)
    expect(unknownRes.body).toEqual(wrongPassRes.body)

    // Trigger 5 failed attempts to activate temporary lockout
    for (let i = 0; i < 4; i += 1) {
      await request(app).post('/api/auth/login').send({
        username: 'demo.patient.1',
        password: 'wrong-password-123',
      })
    }

    const lockedRes = await request(app).post('/api/auth/login').send({
      username: 'demo.patient.1',
      password: DEMO_ONLY_PASSWORDS.patient,
    })
    expect(lockedRes.status).toBe(429)
  })

  it('enforces express-rate-limit on /api/auth/login', async () => {
    const env = loadEnv()
    const tightApp = createApp({
      clientOrigin: env.CLIENT_ORIGIN,
      pingDatabase: db.pingDatabase,
      prisma: db.prisma,
      jwtSecret: env.JWT_SECRET,
      jwtExpiresIn: env.JWT_EXPIRES_IN,
      nodeEnv: 'test',
      loginRateLimitMax: 2,
    })

    await request(tightApp).post('/api/auth/login').send({ username: 'a', password: 'b' })
    await request(tightApp).post('/api/auth/login').send({ username: 'a', password: 'b' })
    const thirdRes = await request(tightApp)
      .post('/api/auth/login')
      .send({ username: 'a', password: 'b' })

    expect(thirdRes.status).toBe(429)
  })

  it('enforces server-side RBAC: rejects wrong role and blocks unapproved doctors', async () => {
    const workerAgent = request.agent(app)
    await workerAgent.post('/api/auth/login').send({
      username: 'demo.worker.1',
      password: DEMO_ONLY_PASSWORDS.worker,
    })

    expect((await workerAgent.get('/api/roles/worker/access')).status).toBe(200)
    expect((await workerAgent.get('/api/roles/doctor/access')).status).toBe(403)
    expect((await workerAgent.get('/api/roles/admin/access')).status).toBe(403)

    const pendingDocAgent = request.agent(app)
    await pendingDocAgent.post('/api/auth/login').send({
      username: 'demo.doctor.pending',
      password: DEMO_ONLY_PASSWORDS.doctor,
    })

    const blockedDocRes = await pendingDocAgent.get('/api/roles/doctor/access')
    expect(blockedDocRes.status).toBe(403)
    expect(blockedDocRes.body.error.message).toContain(
      'demo verification, not an official credential check',
    )

    const approvedDocAgent = request.agent(app)
    await approvedDocAgent.post('/api/auth/login').send({
      username: 'demo.doctor.approved',
      password: DEMO_ONLY_PASSWORDS.doctor,
    })
    expect((await approvedDocAgent.get('/api/roles/doctor/access')).status).toBe(200)
  })

  it('allows admin demo doctor verification and unblocks newly verified doctor', async () => {
    const adminAgent = request.agent(app)
    await adminAgent.post('/api/auth/login').send({
      username: 'demo.admin',
      password: DEMO_ONLY_PASSWORDS.admin,
    })

    const verifyRes = await adminAgent
      .patch(`/api/roles/admin/doctors/${DEMO_USER_IDS.doctorPending}/verify`)
      .send({ decision: 'verified' })

    expect(verifyRes.status).toBe(200)
    expect(verifyRes.body.disclaimer).toContain(
      'Demo verification, not an official credential check',
    )

    const docAgent = request.agent(app)
    await docAgent.post('/api/auth/login').send({
      username: 'demo.doctor.pending',
      password: DEMO_ONLY_PASSWORDS.doctor,
    })
    expect((await docAgent.get('/api/roles/doctor/access')).status).toBe(200)
  })

  it('restricts public register to patient or pending worker/doctor, rejecting admin and approved overrides', async () => {
    const adminAttempt = await request(app).post('/api/auth/register').send({
      username: 'evil.admin',
      password: 'demo-test-password-123',
      displayName: 'Fake Admin',
      role: 'admin',
    })
    expect(adminAttempt.status).toBe(400)

    const approvedOverrideAttempt = await request(app).post('/api/auth/register').send({
      username: 'sneaky.doc',
      password: 'demo-test-password-123',
      displayName: 'Sneaky Doctor',
      role: 'doctor',
      approvalStatus: 'approved',
    })
    expect(approvedOverrideAttempt.status).toBe(400)

    const pendingDocReg = await request(app).post('/api/auth/register').send({
      username: 'new.demo.doc',
      password: 'demo-test-password-123',
      displayName: 'Dr. New Demo',
      role: 'doctor',
    })
    expect(pendingDocReg.status).toBe(201)
    expect(pendingDocReg.body.user.approvalStatus).toBe('pending')
    expect(pendingDocReg.body.user.doctorVerificationStatus).toBe('pending')

    const patientReg = await request(app).post('/api/auth/register').send({
      username: 'new.demo.patient',
      password: 'demo-test-password-123',
      displayName: 'New Demo Patient',
      role: 'patient',
    })
    expect(patientReg.status).toBe(201)
    expect(patientReg.body.user.approvalStatus).toBe('approved')
  })

  it('audit helper writes non-medical logs and rejects sensitive or clinical keys', async () => {
    await recordAuditLog(db.prisma, {
      actorUserId: DEMO_USER_IDS.admin,
      actorRole: 'admin',
      action: 'TEST_NON_MEDICAL_EVENT',
      metadata: { demoFlag: true },
    })

    const count = await db.prisma.auditLog.count({
      where: { action: 'TEST_NON_MEDICAL_EVENT' },
    })
    expect(count).toBe(1)

    await expect(
      recordAuditLog(db.prisma, {
        actorUserId: DEMO_USER_IDS.admin,
        actorRole: 'admin',
        action: 'UNSAFE_EVENT',
        metadata: { password: 'leak' },
      }),
    ).rejects.toThrow(/Unsafe key/i)

    await expect(
      recordAuditLog(db.prisma, {
        actorUserId: DEMO_USER_IDS.admin,
        actorRole: 'admin',
        action: 'UNSAFE_EVENT',
        metadata: { symptoms: 'fever' },
      }),
    ).rejects.toThrow(/Unsafe key/i)
  })
})

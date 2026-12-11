import bcrypt from 'bcryptjs'
import { Router, type CookieOptions, type Request, type Response } from 'express'
import { rateLimit } from 'express-rate-limit'
import jwt, { type SignOptions } from 'jsonwebtoken'
import { z } from 'zod'
import type { PrismaClient } from '../generated/prisma/client.js'
import { SESSION_COOKIE_NAME, type createAuthMiddleware } from '../middleware/auth.js'
import { recordAuditLog } from '../services/audit.js'

const MAX_FAILED_LOGIN_ATTEMPTS = 5
const LOCKOUT_DURATION_MS = 5 * 60 * 1000
const BCRYPT_ROUNDS = 12

// Public registration only permits patient, or pending health_worker/doctor (never admin or pre-approved status)
const registerSchema = z
  .object({
    username: z
      .string()
      .trim()
      .min(3)
      .max(50)
      .regex(/^[a-zA-Z0-9._-]+$/, 'Username may contain letters, numbers, dots, underscores, hyphens'),
    password: z.string().min(8).max(128),
    displayName: z.string().trim().min(2).max(100),
    role: z.enum(['patient', 'health_worker', 'doctor']),
    qualification: z.string().trim().min(2).max(120).optional(),
    registrationNumber: z.string().trim().min(2).max(60).optional(),
    registrationCouncil: z.string().trim().min(2).max(120).optional(),
  })
  .strict()

const loginSchema = z
  .object({
    username: z.string().trim().min(1).max(50),
    password: z.string().min(1).max(128),
  })
  .strict()

export interface AuthRouterDeps {
  prisma: PrismaClient
  jwtSecret: string
  jwtExpiresIn: string
  nodeEnv: 'development' | 'test' | 'production'
  authMiddleware: ReturnType<typeof createAuthMiddleware>
  loginRateLimitMax?: number
}

function buildCookieOptions(nodeEnv: 'development' | 'test' | 'production'): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: nodeEnv === 'production',
    path: '/',
    maxAge: 60 * 60 * 1000,
  }
}

export function createAuthRouter({
  prisma,
  jwtSecret,
  jwtExpiresIn,
  nodeEnv,
  authMiddleware,
  loginRateLimitMax = 20,
}: AuthRouterDeps): Router {
  const router = Router()
  const cookieOptions = buildCookieOptions(nodeEnv)

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: loginRateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many login requests. Please try again later.',
      },
    },
  })

  router.post('/register', async (req: Request, res: Response) => {
    const parsed = registerSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_REGISTRATION',
          message: 'Invalid registration input',
          details: parsed.error.flatten().fieldErrors,
        },
      })
      return
    }

    const { username, password, displayName, role, qualification, registrationNumber, registrationCouncil } =
      parsed.data

    const existing = await prisma.user.findUnique({ where: { username } })
    if (existing) {
      res.status(409).json({
        error: { code: 'USERNAME_TAKEN', message: 'Username is already registered' },
      })
      return
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS)
    const approvalStatus = role === 'patient' ? 'approved' : 'pending'

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          username,
          passwordHash,
          role,
          approvalStatus,
          displayName,
        },
      })

      if (role === 'doctor') {
        // Demo verification, not an official credential check
        await tx.doctorProfile.create({
          data: {
            userId: user.id,
            fullName: displayName,
            qualification: qualification ?? 'Pending Demo Qualification',
            registrationNumber: registrationNumber ?? 'DEMO-PENDING',
            registrationCouncil: registrationCouncil ?? 'Demo Medical Council (Fictional)',
            verificationStatus: 'pending',
            isDemoCredential: true,
            reviewNotes: 'Demo verification, not an official credential check',
          },
        })
      }

      return user
    })

    await recordAuditLog(prisma, {
      actorUserId: created.id,
      actorRole: created.role,
      action: 'USER_REGISTERED',
      targetType: 'user',
      targetId: created.id,
      metadata: {
        role: created.role,
        approvalStatus: created.approvalStatus,
      },
    })

    const signOptions: SignOptions = { expiresIn: jwtExpiresIn as SignOptions['expiresIn'] }
    const token = jwt.sign({ sub: created.id, role: created.role }, jwtSecret, signOptions)
    res.cookie(SESSION_COOKIE_NAME, token, cookieOptions)

    res.status(201).json({
      user: {
        id: created.id,
        username: created.username,
        role: created.role,
        approvalStatus: created.approvalStatus,
        displayName: created.displayName,
        facilityId: created.facilityId,
        doctorVerificationStatus: created.role === 'doctor' ? 'pending' : null,
      },
    })
  })

  router.post('/login', loginLimiter, async (req: Request, res: Response) => {
    const parsed = loginSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        error: { code: 'INVALID_INPUT', message: 'Username and password are required' },
      })
      return
    }

    const { username, password } = parsed.data
    const user = await prisma.user.findUnique({
      where: { username },
      include: { doctorProfile: true },
    })

    const invalidError = {
      error: { code: 'INVALID_CREDENTIALS', message: 'Invalid username or password' },
    }

    if (!user || !user.isActive) {
      res.status(401).json(invalidError)
      return
    }

    const now = new Date()
    if (user.lockedUntil && user.lockedUntil > now) {
      res.status(429).json({
        error: {
          code: 'ACCOUNT_TEMPORARILY_LOCKED',
          message: 'Too many failed login attempts. Try again later.',
        },
      })
      return
    }

    const passwordMatch = await bcrypt.compare(password, user.passwordHash)
    if (!passwordMatch) {
      const nextAttempts = user.failedLoginAttempts + 1
      const shouldLock = nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: shouldLock ? 0 : nextAttempts,
          lockedUntil: shouldLock ? new Date(now.getTime() + LOCKOUT_DURATION_MS) : null,
          revision: { increment: 1 },
        },
      })

      await recordAuditLog(prisma, {
        actorUserId: user.id,
        actorRole: user.role,
        action: shouldLock ? 'LOGIN_LOCKED' : 'LOGIN_FAILED',
        targetType: 'user',
        targetId: user.id,
        metadata: { temporaryLockApplied: shouldLock },
      })

      if (shouldLock) {
        res.status(429).json({
          error: {
            code: 'ACCOUNT_TEMPORARILY_LOCKED',
            message: 'Too many failed login attempts. Try again later.',
          },
        })
        return
      }

      res.status(401).json(invalidError)
      return
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        revision: { increment: 1 },
      },
    })

    await recordAuditLog(prisma, {
      actorUserId: user.id,
      actorRole: user.role,
      action: 'LOGIN_SUCCESS',
      targetType: 'user',
      targetId: user.id,
      metadata: { role: user.role },
    })

    const signOptions: SignOptions = { expiresIn: jwtExpiresIn as SignOptions['expiresIn'] }
    const token = jwt.sign({ sub: user.id, role: user.role }, jwtSecret, signOptions)
    res.cookie(SESSION_COOKIE_NAME, token, cookieOptions)

    res.status(200).json({
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        approvalStatus: user.approvalStatus,
        displayName: user.displayName,
        facilityId: user.facilityId,
        doctorVerificationStatus: user.doctorProfile?.verificationStatus ?? null,
      },
    })
  })

  router.post('/logout', async (req: Request, res: Response) => {
    const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined
    if (token) {
      try {
        const verified = jwt.verify(token, jwtSecret)
        if (typeof verified !== 'string' && typeof verified.sub === 'string') {
          await recordAuditLog(prisma, {
            actorUserId: verified.sub,
            actorRole: String(verified.role ?? ''),
            action: 'LOGOUT',
            targetType: 'user',
            targetId: verified.sub,
          })
        }
      } catch {
        // Ignore invalid/expired token on logout
      }
    }

    res.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      sameSite: 'lax',
      secure: nodeEnv === 'production',
      path: '/',
    })
    res.status(200).json({ status: 'ok' })
  })

  router.get('/me', authMiddleware.requireAuth, (req: Request, res: Response) => {
    res.status(200).json({ user: req.authUser })
  })

  return router
}

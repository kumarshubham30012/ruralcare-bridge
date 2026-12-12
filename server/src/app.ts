import cookieParser from 'cookie-parser'
import cors from 'cors'
import express, { type Express, type Request, type Response } from 'express'
import helmet from 'helmet'
import type { PrismaClient } from './generated/prisma/client.js'
import { createAuthMiddleware } from './middleware/auth.js'
import { createAdminRouter } from './routes/admin.js'
import { createAuthRouter } from './routes/auth.js'
import { createConsentsRouter } from './routes/consents.js'
import { createConsultationsRouter } from './routes/consultations.js'
import { createDoctorRouter } from './routes/doctor.js'
import { createFollowUpsRouter } from './routes/followUps.js'
import { createNotificationsRouter } from './routes/notifications.js'
import { createObservationsRouter } from './routes/observations.js'
import { createPatientsRouter } from './routes/patients.js'
import { createReferralsRouter } from './routes/referrals.js'
import { createRolesRouter } from './routes/roles.js'
import { createWorkerOperationsRouter } from './routes/workerOperations.js'

export interface AppDependencies {
  clientOrigin: string
  pingDatabase: () => Promise<void>
  prisma?: PrismaClient
  jwtSecret?: string
  jwtExpiresIn?: string
  nodeEnv?: 'development' | 'test' | 'production'
  loginRateLimitMax?: number
}

export function createApp({
  clientOrigin,
  pingDatabase,
  prisma,
  jwtSecret,
  jwtExpiresIn = '1h',
  nodeEnv = 'development',
  loginRateLimitMax = 20,
}: AppDependencies): Express {
  const app = express()

  app.use(helmet())
  app.use(
    cors({
      origin: clientOrigin,
      credentials: true,
    }),
  )
  app.use(express.json())
  app.use(cookieParser())

  app.get('/api/health', async (_req: Request, res: Response) => {
    try {
      await pingDatabase()
      res.status(200).json({ status: 'ok', database: 'ok' })
    } catch (error) {
      console.error(
        'Database health ping failed:',
        error instanceof Error ? error.message : 'Unknown error',
      )
      res.status(503).json({ status: 'error', database: 'error' })
    }
  })

  if (prisma && jwtSecret) {
    const authMiddleware = createAuthMiddleware(prisma, jwtSecret)

    app.use(
      '/api/auth',
      createAuthRouter({
        prisma,
        jwtSecret,
        jwtExpiresIn,
        nodeEnv,
        authMiddleware,
        loginRateLimitMax,
      }),
    )

    app.use(
      '/api/roles',
      createRolesRouter({
        prisma,
        authMiddleware,
      }),
    )

    app.use('/api/patients', createPatientsRouter({ prisma, authMiddleware }))
    app.use('/api/consents', createConsentsRouter({ prisma, authMiddleware }))
    app.use('/api/observations', createObservationsRouter({ prisma, authMiddleware }))
    app.use('/api/consultations', createConsultationsRouter({ prisma, authMiddleware }))
    app.use('/api/doctor', createDoctorRouter({ prisma, authMiddleware }))
    app.use('/api/admin', createAdminRouter({ prisma, authMiddleware }))
    app.use('/api/referrals', createReferralsRouter({ prisma, authMiddleware }))
    app.use('/api/follow-ups', createFollowUpsRouter({ prisma, authMiddleware }))
    app.use('/api/notifications', createNotificationsRouter({ prisma, authMiddleware }))
    app.use('/api/worker', createWorkerOperationsRouter({ prisma, authMiddleware }))
  }

  return app
}

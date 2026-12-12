import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import type {
  ApprovalStatus,
  DoctorVerificationStatus,
  PrismaClient,
  UserRole,
} from '../generated/prisma/client.js'

export const SESSION_COOKIE_NAME = 'rcb_session'

export interface AuthenticatedUser {
  id: string
  username: string
  role: UserRole
  approvalStatus: ApprovalStatus
  displayName: string
  facilityId: string | null
  // Demo verification, not an official credential check
  doctorVerificationStatus: DoctorVerificationStatus | null
}

export interface SessionJwtPayload {
  sub: string
  role: UserRole
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser
    }
  }
}

export function createAuthMiddleware(prisma: PrismaClient, jwtSecret: string) {
  async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
    const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined
    if (!token) {
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
      })
      return
    }

    let payload: SessionJwtPayload
    try {
      const verified = jwt.verify(token, jwtSecret)
      if (typeof verified === 'string' || typeof verified.sub !== 'string') {
        throw new Error('Invalid token payload')
      }
      payload = { sub: verified.sub, role: verified.role as UserRole }
    } catch {
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Invalid or expired session' },
      })
      return
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: { doctorProfile: true },
    })

    if (!user || !user.isActive) {
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Session user not found or inactive' },
      })
      return
    }

    req.authUser = {
      id: user.id,
      username: user.username,
      role: user.role,
      approvalStatus: user.approvalStatus,
      displayName: user.displayName,
      facilityId: user.facilityId,
      doctorVerificationStatus: user.doctorProfile?.verificationStatus ?? null,
    }

    next()
  }

  function requireRole(allowedRoles: readonly UserRole[]) {
    return (req: Request, res: Response, next: NextFunction): void => {
      if (!req.authUser) {
        res.status(401).json({
          error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
        })
        return
      }

      if (!allowedRoles.includes(req.authUser.role)) {
        res.status(403).json({
          error: { code: 'FORBIDDEN', message: 'Insufficient role permissions' },
        })
        return
      }

      next()
    }
  }

  function requireApprovedWorker(req: Request, res: Response, next: NextFunction): void {
    if (!req.authUser || req.authUser.role !== 'health_worker') {
      res.status(403).json({
        error: { code: 'FORBIDDEN', message: 'Health worker role required' },
      })
      return
    }

    if (req.authUser.approvalStatus !== 'approved') {
      res.status(403).json({
        error: { code: 'WORKER_NOT_APPROVED', message: 'Health worker account is pending approval' },
      })
      return
    }

    next()
  }

  // Demo verification, not an official credential check
  function requireApprovedDoctor(req: Request, res: Response, next: NextFunction): void {
    if (!req.authUser || req.authUser.role !== 'doctor') {
      res.status(403).json({
        error: { code: 'FORBIDDEN', message: 'Doctor role required' },
      })
      return
    }

    if (
      req.authUser.approvalStatus !== 'approved' ||
      req.authUser.doctorVerificationStatus !== 'verified'
    ) {
      res.status(403).json({
        error: {
          code: 'DOCTOR_NOT_APPROVED',
          message:
            'Doctor account pending demo verification (demo verification, not an official credential check)',
        },
      })
      return
    }

    next()
  }

  function requirePatientOrApprovedWorker(req: Request, res: Response, next: NextFunction): void {
    if (!req.authUser) {
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
      })
      return
    }

    if (req.authUser.role === 'patient') {
      next()
      return
    }

    if (req.authUser.role === 'health_worker') {
      if (req.authUser.approvalStatus !== 'approved') {
        res.status(403).json({
          error: {
            code: 'WORKER_NOT_APPROVED',
            message: 'Health worker account is pending approval',
          },
        })
        return
      }
      if (!req.authUser.facilityId) {
        res.status(403).json({
          error: {
            code: 'FACILITY_REQUIRED',
            message: 'Health worker must be assigned to a facility',
          },
        })
        return
      }
      next()
      return
    }

    res.status(403).json({
      error: { code: 'FORBIDDEN', message: 'Insufficient role permissions' },
    })
  }

  return {
    requireAuth,
    requireRole,
    requireApprovedWorker,
    requireApprovedDoctor,
    requirePatientOrApprovedWorker,
  }
}

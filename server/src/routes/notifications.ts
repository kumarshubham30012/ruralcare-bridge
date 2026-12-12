import { Router, type Request, type Response } from 'express'
import type { PrismaClient } from '../generated/prisma/client.js'
import type { createAuthMiddleware } from '../middleware/auth.js'
import { listNotificationsQuerySchema, markNotificationReadSchema } from '../schemas/phase6.js'
import { getAuthUserOrThrow, isValidUuid } from './phase4Access.js'

export interface NotificationsRouterDeps {
  prisma: PrismaClient
  authMiddleware: ReturnType<typeof createAuthMiddleware>
}

export function createNotificationsRouter({
  prisma,
  authMiddleware,
}: NotificationsRouterDeps): Router {
  const router = Router()
  router.use(authMiddleware.requireAuth)

  // In-app notifications only — no SMS, WhatsApp, or email
  router.get('/', async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const parsed = listNotificationsQuerySchema.safeParse(req.query)
    if (!parsed.success) {
      res.status(400).json({
        error: { code: 'INVALID_QUERY', message: 'Invalid notifications query' },
      })
      return
    }

    const unreadOnly = parsed.data.unreadOnly === 'true'
    const [notifications, unreadCount] = await Promise.all([
      prisma.inAppNotification.findMany({
        where: {
          recipientUserId: authUser.id,
          ...(unreadOnly ? { isRead: false } : {}),
        },
        orderBy: { createdAtServer: 'desc' },
        take: 50,
      }),
      prisma.inAppNotification.count({
        where: { recipientUserId: authUser.id, isRead: false },
      }),
    ])

    res.status(200).json({
      unreadCount,
      notifications: notifications.map((n) => ({
        id: n.id,
        eventType: n.eventType,
        title: n.title,
        plainMessage: n.plainMessage,
        entityType: n.entityType,
        entityId: n.entityId,
        isRead: n.isRead,
        readAt: n.readAt?.toISOString() ?? null,
        createdAtServer: n.createdAtServer.toISOString(),
      })),
    })
  })

  router.patch('/:id/read', async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const notificationId = String(req.params.id)
    if (!isValidUuid(notificationId)) {
      res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid notification ID' } })
      return
    }

    const parsed = markNotificationReadSchema.safeParse(req.body ?? {})
    if (!parsed.success) {
      res.status(400).json({
        error: { code: 'INVALID_INPUT', message: 'Invalid notification update payload' },
      })
      return
    }

    const existing = await prisma.inAppNotification.findUnique({
      where: { id: notificationId },
    })
    if (!existing) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Notification not found' } })
      return
    }

    if (existing.recipientUserId !== authUser.id) {
      res.status(403).json({
        error: { code: 'FORBIDDEN', message: 'Cannot update another user’s notification' },
      })
      return
    }

    const updated = await prisma.inAppNotification.update({
      where: { id: existing.id },
      data: {
        isRead: parsed.data.isRead,
        readAt: parsed.data.isRead ? new Date() : null,
      },
    })

    res.status(200).json({
      notification: {
        id: updated.id,
        eventType: updated.eventType,
        title: updated.title,
        plainMessage: updated.plainMessage,
        entityType: updated.entityType,
        entityId: updated.entityId,
        isRead: updated.isRead,
        readAt: updated.readAt?.toISOString() ?? null,
        createdAtServer: updated.createdAtServer.toISOString(),
      },
    })
  })

  router.post('/mark-all-read', async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const now = new Date()
    const result = await prisma.inAppNotification.updateMany({
      where: { recipientUserId: authUser.id, isRead: false },
      data: { isRead: true, readAt: now },
    })

    res.status(200).json({ markedCount: result.count })
  })

  return router
}

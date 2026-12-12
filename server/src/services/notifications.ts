import crypto from 'node:crypto'
import type { Prisma, PrismaClient } from '../generated/prisma/client.js'

export interface CreateInAppNotificationInput {
  recipientUserIds: Array<string | null | undefined>
  excludeUserId?: string
  eventType: string
  title: string
  plainMessage: string
  entityType: 'referral' | 'follow_up' | 'consultation_request'
  entityId: string
}

// In-app notifications only — never SMS, WhatsApp, or email
export async function createInAppNotifications(
  db: PrismaClient | Prisma.TransactionClient,
  input: CreateInAppNotificationInput,
): Promise<void> {
  const uniqueIds = Array.from(
    new Set(
      input.recipientUserIds.filter(
        (id): id is string => Boolean(id) && id !== input.excludeUserId,
      ),
    ),
  )

  if (uniqueIds.length === 0) {
    return
  }

  await db.inAppNotification.createMany({
    data: uniqueIds.map((recipientUserId) => ({
      id: crypto.randomUUID(),
      recipientUserId,
      eventType: input.eventType,
      title: input.title,
      plainMessage: input.plainMessage,
      entityType: input.entityType,
      entityId: input.entityId,
    })),
  })
}

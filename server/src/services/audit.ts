import type { Prisma, PrismaClient } from '../generated/prisma/client.js'

const FORBIDDEN_AUDIT_KEYS = new Set([
  'password',
  'passwordhash',
  'password_hash',
  'token',
  'jwt',
  'secret',
  'cookie',
  'valuejson',
  'value_json',
  'symptoms',
  'assessmentnotes',
  'assessment_notes',
  'adviceandprescription',
  'advice_and_prescription',
  'clinicalsummary',
  'clinical_summary',
  'chiefcomplaintsummary',
  'chief_complaint_summary',
  'structuredsummary',
  'structured_summary',
  'messagetext',
  'message_text',
  'fullname',
  'full_name',
  'displayname',
  'display_name',
  'notes',
  'chiefcomplaint',
  'phonenumber',
  'phone_number',
  'villagelocality',
  'village_locality',
  'medications',
  'medicationsjson',
  'medications_json',
  'generaladvice',
  'general_advice',
  'rejectionreason',
  'rejection_reason',
  'prescription',
  'instructions',
  'feedbacknotes',
  'feedback_notes',
  'note',
  'missinginfojson',
  'missing_info_json',
  'warningflagsjson',
  'warning_flags_json',
  'reviewnotes',
  'review_notes',
])

function assertSafeAuditMetadata(value: unknown): void {
  if (!value || typeof value !== 'object') {
    return
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      assertSafeAuditMetadata(item)
    }
    return
  }

  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_AUDIT_KEYS.has(key.toLowerCase())) {
      throw new Error(`Unsafe key "${key}" rejected from audit log metadata`)
    }
    assertSafeAuditMetadata(nested)
  }
}

export interface AuditLogInput {
  actorUserId?: string | null
  actorRole?: string | null
  action: string
  targetType?: string | null
  targetId?: string | null
  metadata?: Prisma.InputJsonValue
}

// Non-medical audit helper: rejects secrets, tokens, and clinical fields
export async function recordAuditLog(prisma: PrismaClient, entry: AuditLogInput): Promise<void> {
  const metadata = entry.metadata ?? {}
  assertSafeAuditMetadata(metadata)

  await prisma.auditLog.create({
    data: {
      actorUserId: entry.actorUserId ?? null,
      actorRole: entry.actorRole ?? null,
      action: entry.action,
      targetType: entry.targetType ?? null,
      targetId: entry.targetId ?? null,
      metadataJson: metadata,
    },
  })
}

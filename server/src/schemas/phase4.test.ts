import crypto from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  createConsultationSchema,
  createPatientSchema,
  simulatedAttachmentsArraySchema,
} from './phase4.js'

describe('Phase 4 Zod validation bounds', () => {
  it('rejects oversized patient names and extra unexpected fields', () => {
    const tooLong = createPatientSchema.safeParse({
      id: crypto.randomUUID(),
      fullName: 'A'.repeat(101),
      ageYears: 30,
      sex: 'female',
      villageLocality: 'Demo Ward',
      deviceId: 'dev-1',
      clientCreatedAt: new Date().toISOString(),
    })
    expect(tooLong.success).toBe(false)

    const extraField = createPatientSchema.safeParse({
      id: crypto.randomUUID(),
      fullName: 'Simran Demo',
      ageYears: 30,
      sex: 'female',
      villageLocality: 'Demo Ward',
      deviceId: 'dev-1',
      clientCreatedAt: new Date().toISOString(),
      linkedUserId: crypto.randomUUID(),
    })
    expect(extraField.success).toBe(false)
  })

  it('requires simulated:true on attachment metadata and rejects oversized arrays or payloads', () => {
    const nonSimulated = simulatedAttachmentsArraySchema.safeParse([
      { filename: 'lab.pdf', type: 'application/pdf', size: 1200, simulated: false },
    ])
    expect(nonSimulated.success).toBe(false)

    const tooMany = simulatedAttachmentsArraySchema.safeParse(
      Array.from({ length: 6 }, (_, i) => ({
        filename: `file-${i}.pdf`,
        type: 'application/pdf',
        size: 100,
        simulated: true as const,
      })),
    )
    expect(tooMany.success).toBe(false)

    const oversizedBytes = simulatedAttachmentsArraySchema.safeParse(
      Array.from({ length: 5 }, (_, i) => ({
        filename: `${'x'.repeat(110)}-${i}.pdf`,
        type: 'a'.repeat(60),
        size: 1000,
        simulated: true as const,
      })),
    )
    expect(oversizedBytes.success).toBe(false)

    const overLimitConsult = createConsultationSchema.safeParse({
      id: crypto.randomUUID(),
      patientId: crypto.randomUUID(),
      consentId: crypto.randomUUID(),
      chiefComplaintSummary: 'A'.repeat(501),
      deviceId: 'dev-1',
      clientCreatedAt: new Date().toISOString(),
    })
    expect(overLimitConsult.success).toBe(false)
  })
})

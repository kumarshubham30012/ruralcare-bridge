import type { ReferralStatus, UserRole } from '../generated/prisma/client.js'

export const ALLOWED_REFERRAL_TRANSITIONS: Record<ReferralStatus, readonly ReferralStatus[]> = {
  created: ['awaiting_acceptance'],
  awaiting_acceptance: ['accepted'],
  accepted: ['appointment_scheduled'],
  appointment_scheduled: ['patient_attended'],
  patient_attended: ['feedback_pending'],
  feedback_pending: ['feedback_received'],
  feedback_received: ['closed'],
  closed: [],
}

export const REFERRAL_TRANSITION_ROLES: Record<ReferralStatus, readonly UserRole[]> = {
  created: ['doctor'],
  awaiting_acceptance: ['doctor', 'health_worker'],
  accepted: ['health_worker', 'doctor'],
  appointment_scheduled: ['health_worker', 'doctor'],
  patient_attended: ['health_worker', 'patient'],
  feedback_pending: ['health_worker'],
  feedback_received: ['doctor'],
  closed: ['doctor'],
}

export const REFERRAL_PLAIN_LANGUAGE: Record<ReferralStatus, string> = {
  created: 'Your doctor wrote a referral request. It has not been sent to the next clinic yet.',
  awaiting_acceptance: 'Your referral has been sent and is waiting for the receiving clinic to accept it.',
  accepted: 'The receiving clinic accepted your referral. An appointment date is being arranged.',
  appointment_scheduled: 'Your referral visit date is scheduled. Please attend on the planned date.',
  patient_attended: 'You attended the referral visit. Clinic staff are requesting the doctor’s summary.',
  feedback_pending: 'Waiting for feedback notes from the referral clinic.',
  feedback_received: 'Feedback from the referral visit was received for your doctor to review.',
  closed: 'Your referral care loop is complete and closed by your doctor.',
}

export function isValidReferralTransition(from: ReferralStatus, to: ReferralStatus): boolean {
  return ALLOWED_REFERRAL_TRANSITIONS[from].includes(to)
}

export function canRolePerformReferralTransition(role: UserRole, to: ReferralStatus): boolean {
  return REFERRAL_TRANSITION_ROLES[to].includes(role)
}

export function getAllowedNextTransitionsForRole(
  current: ReferralStatus,
  role: UserRole,
): ReferralStatus[] {
  return ALLOWED_REFERRAL_TRANSITIONS[current].filter((next) =>
    REFERRAL_TRANSITION_ROLES[next].includes(role),
  )
}

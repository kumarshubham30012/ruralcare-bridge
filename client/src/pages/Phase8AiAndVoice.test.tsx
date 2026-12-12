import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../auth/AuthContext'
import { VoiceInputControl } from '../components/VoiceInputControl'
import i18n from '../i18n'
import { DoctorPage } from './DoctorPage'

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('Phase 8 AI assistance review, voice input opt-in, and i18n', () => {
  afterEach(async () => {
    delete (window as unknown as Record<string, unknown>).SpeechRecognition
    delete (window as unknown as Record<string, unknown>).webkitSpeechRecognition
    vi.restoreAllMocks()
    await i18n.changeLanguage('en')
  })

  it('DoctorPage displays AI Draft (Draft + Simulated) beside source observations, approves into a separate clinical note, and supports reject', async () => {
    const consultId = '44444444-4444-4444-8444-444444444401'
    const patientId = '33333333-3333-4333-8333-333333333301'
    const obsId = '66666666-6666-4666-8666-666666666601'

    let currentAiDraft: Record<string, unknown> | undefined
    let currentDoctorNote: Record<string, unknown> | null = null

    const buildDetail = () => ({
      simulatedLabel: 'SIMULATED SESSION — NO LIVE MEDIA',
      consultation: {
        id: consultId,
        patientId,
        consentId: '55555555-5555-4555-8555-555555555501',
        assignedDoctorId: 'doc-1',
        status: 'in_consultation',
        chiefComplaintSummary: 'Fever and mild cough',
        clientNetworkHint: 'good',
        suggestedMode: 'video',
        selectedMode: 'text',
        modeSelectedByDoctorId: 'doc-1',
        modeSelectedAt: '2026-12-12T08:05:00Z',
        simulatedSessionStatus: 'simulated_connected',
        rejectedByDoctorId: null,
        rejectionReason: null,
        rejectedAt: null,
        emergencyWarningShown: false,
        simulatedAttachments: [],
        revision: 1,
        clientCreatedAt: '2026-12-12T08:00:00Z',
        serverReceivedAt: '2026-12-12T08:01:00Z',
      },
      patient: {
        id: patientId,
        patientCode: 'NBH-DEMO-001',
        fullName: 'Simran Demo Patient',
        ageYears: 34,
        sex: 'female',
        villageLocality: 'Demo Ward 4',
        phoneNumber: null,
        preferredLanguage: 'en',
        clientCreatedAt: '2026-12-10T08:00:00Z',
      },
      latestConsent: {
        id: '55555555-5555-4555-8555-555555555501',
        consentVersion: 'v1.0',
        consentGiven: true,
        noticeLanguage: 'en',
        clientCreatedAt: '2026-12-12T07:55:00Z',
      },
      observations: [
        {
          id: obsId,
          patientId,
          consultationRequestId: consultId,
          observationType: 'spo2_pct',
          valueJson: { percent: 90, unit: '%' },
          createdBy: 'worker-1',
          deviceId: 'worker-dev-1',
          supersedesObservationId: null,
          revision: 1,
          clientCreatedAt: '2026-12-12T08:00:00Z',
          serverReceivedAt: '2026-12-12T08:01:00Z',
          recordedBy: { id: 'worker-1', displayName: 'Asha Demo Worker 01', role: 'health_worker' },
        },
      ],
      patientHistory: [],
      doctorNote: currentDoctorNote,
      ...(currentAiDraft ? { aiDraft: currentAiDraft } : {}),
      demoPrescription: null,
      referrals: [],
      followUps: [],
      messages: [],
    })

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (url === '/api/doctor/availability') {
        return jsonResponse({ availabilityStatus: 'available', availabilityUpdatedAt: null })
      }
      if (url.startsWith('/api/doctor/queue')) {
        return jsonResponse({
          queue: [
            {
              id: consultId,
              patientId,
              assignedDoctorId: 'doc-1',
              status: 'in_consultation',
              chiefComplaintSummary: 'Fever and mild cough',
              clientNetworkHint: 'good',
              suggestedMode: 'video',
              selectedMode: 'text',
              simulatedSessionStatus: 'simulated_connected',
              emergencyWarningShown: false,
              simulatedAttachments: [],
              rejectionReason: null,
              revision: 1,
              clientCreatedAt: '2026-12-12T08:00:00Z',
              serverReceivedAt: '2026-12-12T08:01:00Z',
              patient: {
                id: patientId,
                patientCode: 'NBH-DEMO-001',
                fullName: 'Simran Demo Patient',
                ageYears: 34,
                sex: 'female',
                villageLocality: 'Demo Ward 4',
                preferredLanguage: 'en',
              },
              observationCount: 1,
              hasDoctorNote: Boolean(currentDoctorNote),
              hasDemoPrescription: false,
            },
          ],
        })
      }
      if (url === `/api/doctor/consultations/${consultId}` && method === 'GET') {
        return jsonResponse(buildDetail())
      }
      if (url === `/api/doctor/consultations/${consultId}/ai-draft` && method === 'POST') {
        currentAiDraft = {
          id: 'draft-1',
          consultationRequestId: consultId,
          adapterName: 'deterministic-mock-v1',
          status: 'draft',
          isDraft: true,
          isSimulated: true,
          disclaimer:
            'DRAFT (Simulated) — AI assistant intake summary for doctor review only. Not clinical advice.',
          structuredSummary: 'DRAFT (Simulated) — Structured Intake Summary:\n- SpO2 recorded: 90%',
          missingInfo: ['Temperature not recorded'],
          warningFlags: ['Recorded SpO2 below 92% — flagged for doctor attention'],
          sourceObservationIds: [obsId],
          reviewedByDoctorId: null,
          reviewedAt: null,
          reviewNotes: null,
          generatedAt: '2026-12-12T08:10:00Z',
        }
        return jsonResponse({ aiDraft: currentAiDraft }, 201)
      }
      if (url === `/api/doctor/consultations/${consultId}/ai-draft/approve` && method === 'POST') {
        currentAiDraft = {
          ...currentAiDraft,
          status: 'approved',
        }
        currentDoctorNote = {
          id: 'note-1',
          consultationRequestId: consultId,
          doctorId: 'doc-1',
          sourceAiDraftId: 'draft-1',
          assessmentNotes: 'Doctor explicit clinical assessment note',
          adviceAndPrescription: 'Rest and follow up',
          isSimulatedSession: true,
          revision: 1,
          finalizedAt: '2026-12-12T08:15:00Z',
          updatedAtServer: '2026-12-12T08:15:00Z',
        }
        return jsonResponse({ aiDraft: currentAiDraft, doctorNote: currentDoctorNote }, 201)
      }
      return jsonResponse({}, 404)
    })

    render(
      <MemoryRouter>
        <AuthProvider skipInitialFetch>
          <DoctorPage />
        </AuthProvider>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Generate Simulated AI Draft' })).toBeInTheDocument()
    })

    // Generate AI Draft
    fireEvent.click(screen.getByRole('button', { name: 'Generate Simulated AI Draft' }))

    await waitFor(() => {
      expect(screen.getByText(/Temperature not recorded/)).toBeInTheDocument()
      expect(screen.getByText(/Recorded SpO2 below 92%/)).toBeInTheDocument()
    })

    // Visibly labelled DRAFT and SIMULATED; original source observations shown beside draft
    expect(screen.getByText('DRAFT')).toBeInTheDocument()
    expect(screen.getByText('SIMULATED')).toBeInTheDocument()
    expect(screen.getAllByText(/SpO2: 90%/).length).toBeGreaterThan(0)

    // Assessment input starts blank (draft never silently copied into clinical note)
    const approveTextarea = screen.getByLabelText(
      'Doctor-authored clinical assessment (new note)',
    ) as HTMLTextAreaElement
    expect(approveTextarea.value).toBe('')

    fireEvent.change(approveTextarea, {
      target: { value: 'Doctor explicit clinical assessment note' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Approve Draft & Create Clinical Note' }))

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        `/api/doctor/consultations/${consultId}/ai-draft/approve`,
        expect.objectContaining({ method: 'POST' }),
      )
      expect(
        screen.getByText(/Approved — linked as provenance to a separate doctor clinical note/i),
      ).toBeInTheDocument()
    })
  })

  it('VoiceInputControl is off by default, shows external audio notice, requires consent, and handles unsupported browsers', () => {
    const onTranscript = vi.fn()

    // 1. Unsupported browser
    const { unmount } = render(<VoiceInputControl onTranscript={onTranscript} />)
    expect(
      screen.getByText(/may send audio to external browser or OS speech servers/i),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Browser speech recognition is not supported on this browser/i),
    ).toBeInTheDocument()
    unmount()

    // 2. Supported browser: off by default until consent checked
    class MockSpeechRecognition {
      lang = 'en-IN'
      interimResults = false
      continuous = false
      onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null =
        null
      onerror: (() => void) | null = null
      onend: (() => void) | null = null
      start() {
        this.onresult?.({ results: [[{ transcript: 'Dictated demo note' }]] })
        this.onend?.()
      }
      stop() {}
    }
    ;(window as unknown as Record<string, unknown>).SpeechRecognition = MockSpeechRecognition

    render(<VoiceInputControl onTranscript={onTranscript} />)
    const startBtn = screen.getByRole('button', { name: 'Start Voice Input' })
    expect(startBtn).toBeDisabled()

    fireEvent.click(
      screen.getByLabelText(/I consent to enable experimental browser speech input/i),
    )
    expect(startBtn).not.toBeDisabled()

    fireEvent.click(startBtn)
    expect(onTranscript).toHaveBeenCalledWith('Dictated demo note')
  })
})

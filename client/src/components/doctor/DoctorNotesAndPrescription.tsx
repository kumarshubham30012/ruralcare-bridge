import { useState, type FormEvent } from 'react'
import type { DemoMedicationItem, DoctorCaseDetail } from '../../api/doctorApi'
import { VoiceInputControl } from '../VoiceInputControl'
import { Banner, Button, Card, FormField } from '../ui'

export interface DoctorNotesAndPrescriptionProps {
  detail: DoctorCaseDetail
  busy: boolean
  onSaveNote: (payload: {
    assessmentNotes: string
    adviceAndPrescription: string
    finalizeConsultation: boolean
  }) => Promise<void>
  onSavePrescription: (payload: {
    medications: DemoMedicationItem[]
    generalAdvice: string
  }) => Promise<void>
}

function emptyMedicationRow(): DemoMedicationItem {
  return {
    medicationName: '',
    strengthText: '',
    instructionsText: '',
    durationText: '',
  }
}

export function DoctorNotesAndPrescription({
  detail,
  busy,
  onSaveNote,
  onSavePrescription,
}: DoctorNotesAndPrescriptionProps) {
  const { consultation, doctorNote, demoPrescription } = detail
  const canEditClinicalRecords =
    consultation.status === 'in_consultation' || consultation.status === 'completed'

  const [assessmentNotes, setAssessmentNotes] = useState(doctorNote?.assessmentNotes ?? '')
  const [adviceAndPrescription, setAdviceAndPrescription] = useState(
    doctorNote?.adviceAndPrescription ?? '',
  )
  const [finalizeConsultation, setFinalizeConsultation] = useState(false)

  const [medications, setMedications] = useState<DemoMedicationItem[]>(
    demoPrescription?.medicationsJson && demoPrescription.medicationsJson.length > 0
      ? demoPrescription.medicationsJson
      : [emptyMedicationRow()],
  )
  const [generalAdvice, setGeneralAdvice] = useState(demoPrescription?.generalAdvice ?? '')

  const handleNoteSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    await onSaveNote({
      assessmentNotes,
      adviceAndPrescription,
      finalizeConsultation,
    })
  }

  const handlePrescriptionSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    await onSavePrescription({
      medications,
      generalAdvice,
    })
  }

  const updateMedField = (
    index: number,
    field: keyof DemoMedicationItem,
    value: string,
  ) => {
    setMedications((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row)),
    )
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card
        title="Clinical Notes (Approved Doctors Only)"
        subtitle="Stored in doctor_notes separately from worker observations and AI drafts."
      >
        <form onSubmit={(e) => void handleNoteSubmit(e)} className="space-y-3">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="doctor-assessment-notes"
              className="text-sm font-semibold text-[var(--color-ink-primary)]"
            >
              Doctor clinical assessment notes
            </label>
            <textarea
              id="doctor-assessment-notes"
              rows={4}
              required
              minLength={3}
              value={assessmentNotes}
              onChange={(e) => setAssessmentNotes(e.target.value)}
              disabled={!canEditClinicalRecords || busy}
              placeholder="Enter doctor clinical assessment (fictional demo)..."
              className="w-full rounded-lg border border-[var(--color-border-strong)] bg-white px-3.5 py-2.5 text-sm"
            />
          </div>

          <VoiceInputControl
            disabled={!canEditClinicalRecords || busy}
            onTranscript={(spoken) =>
              setAssessmentNotes((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken))
            }
          />

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="doctor-plain-advice"
              className="text-sm font-semibold text-[var(--color-ink-primary)]"
            >
              Plain-language clinical advice
            </label>
            <textarea
              id="doctor-plain-advice"
              rows={3}
              value={adviceAndPrescription}
              onChange={(e) => setAdviceAndPrescription(e.target.value)}
              disabled={!canEditClinicalRecords || busy}
              placeholder="Enter plain-language care advice..."
              className="w-full rounded-lg border border-[var(--color-border-strong)] bg-white px-3.5 py-2.5 text-sm"
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-[var(--color-ink-primary)]">
            <input
              type="checkbox"
              checked={finalizeConsultation}
              onChange={(e) => setFinalizeConsultation(e.target.checked)}
              disabled={!canEditClinicalRecords || busy}
              className="h-4 w-4"
            />
            <span>Mark consultation completed on save</span>
          </label>

          {doctorNote ? (
            <p className="text-xs text-[var(--color-ink-secondary)]">
              Saved note revision {doctorNote.revision} · Last updated{' '}
              {new Date(doctorNote.updatedAtServer).toLocaleString()}
            </p>
          ) : null}

          <Button type="submit" disabled={!canEditClinicalRecords || busy}>
            {doctorNote ? 'Update Clinical Note' : 'Save Clinical Note'}
          </Button>
        </form>
      </Card>

      <Card
        title="DEMO Prescription (Fictional Prototype Only)"
        subtitle="Doctor enters all details manually. The app provides zero dosage suggestions."
      >
        <div className="space-y-3">
          <Banner variant="demo" title="DEMO PRESCRIPTION — NOT VALID FOR DISPENSING">
            Fictional demo form only. No automatic drug or dosage suggestions are provided.
          </Banner>

          <form onSubmit={(e) => void handlePrescriptionSubmit(e)} className="space-y-3">
            {medications.map((med, idx) => (
              <div
                key={idx}
                className="space-y-2 rounded-lg border border-[var(--color-border-strong)] bg-slate-50 p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-[var(--color-ink-secondary)]">
                    DEMO Item #{idx + 1}
                  </span>
                  {medications.length > 1 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={!canEditClinicalRecords || busy}
                      onClick={() =>
                        setMedications((prev) => prev.filter((_, itemIdx) => itemIdx !== idx))
                      }
                    >
                      Remove
                    </Button>
                  ) : null}
                </div>

                <FormField
                  id={`rx-name-${idx}`}
                  label="Medication name (fictional demo)"
                  required
                  value={med.medicationName}
                  onChange={(e) => updateMedField(idx, 'medicationName', e.target.value)}
                  disabled={!canEditClinicalRecords || busy}
                  placeholder="Doctor-entered name"
                />

                <div className="grid gap-2 sm:grid-cols-2">
                  <FormField
                    id={`rx-strength-${idx}`}
                    label="Strength / dose (doctor entered)"
                    value={med.strengthText}
                    onChange={(e) => updateMedField(idx, 'strengthText', e.target.value)}
                    disabled={!canEditClinicalRecords || busy}
                    placeholder="No app suggestion"
                  />
                  <FormField
                    id={`rx-duration-${idx}`}
                    label="Duration (doctor entered)"
                    value={med.durationText}
                    onChange={(e) => updateMedField(idx, 'durationText', e.target.value)}
                    disabled={!canEditClinicalRecords || busy}
                    placeholder="No app suggestion"
                  />
                </div>

                <FormField
                  id={`rx-instructions-${idx}`}
                  label="Instructions (doctor entered)"
                  required
                  value={med.instructionsText}
                  onChange={(e) => updateMedField(idx, 'instructionsText', e.target.value)}
                  disabled={!canEditClinicalRecords || busy}
                  placeholder="Doctor-entered instructions"
                />
              </div>
            ))}

            <Button
              type="button"
              variant="secondary"
              disabled={!canEditClinicalRecords || busy}
              onClick={() => setMedications((prev) => [...prev, emptyMedicationRow()])}
            >
              Add Medication Row
            </Button>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="rx-general-advice"
                className="text-sm font-semibold text-[var(--color-ink-primary)]"
              >
                DEMO prescription general advice
              </label>
              <textarea
                id="rx-general-advice"
                rows={2}
                value={generalAdvice}
                onChange={(e) => setGeneralAdvice(e.target.value)}
                disabled={!canEditClinicalRecords || busy}
                placeholder="Optional general guidance..."
                className="w-full rounded-lg border border-[var(--color-border-strong)] bg-white px-3.5 py-2 text-sm"
              />
            </div>

            {demoPrescription ? (
              <p className="text-xs text-[var(--color-ink-secondary)]">
                Saved DEMO prescription revision {demoPrescription.revision}
              </p>
            ) : null}

            <Button type="submit" disabled={!canEditClinicalRecords || busy}>
              {demoPrescription ? 'Update DEMO Prescription' : 'Save DEMO Prescription'}
            </Button>
          </form>
        </div>
      </Card>
    </div>
  )
}

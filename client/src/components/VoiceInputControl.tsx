import { Mic, MicOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './ui'

interface SpeechRecognitionAlternativeLike {
  transcript: string
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike
  isFinal: boolean
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>
}

interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor
    webkitSpeechRecognition?: SpeechRecognitionConstructor
  }
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null
}

export interface VoiceInputControlProps {
  disabled?: boolean
  onTranscript: (text: string) => void
}

export function VoiceInputControl({ disabled = false, onTranscript }: VoiceInputControlProps) {
  const { t, i18n } = useTranslation()
  const SpeechCtor = getSpeechRecognitionConstructor()
  const isSupported = SpeechCtor !== null

  const [consentGiven, setConsentGiven] = useState(false)
  const [listening, setListening] = useState(false)
  const [voiceError, setVoiceError] = useState<string | null>(null)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop()
    }
  }, [])

  const handleToggleListening = () => {
    if (!SpeechCtor || !consentGiven || disabled) return

    if (listening) {
      recognitionRef.current?.stop()
      setListening(false)
      return
    }

    setVoiceError(null)
    const recognition = new SpeechCtor()
    recognition.lang = i18n.language.startsWith('hi') ? 'hi-IN' : 'en-IN'
    recognition.interimResults = false
    recognition.continuous = false
    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      const parts: string[] = []
      for (let i = 0; i < event.results.length; i += 1) {
        const res = event.results[i]
        if (res?.[0]?.transcript) {
          parts.push(res[0].transcript.trim())
        }
      }
      const combined = parts.join(' ').trim()
      if (combined) {
        onTranscript(combined)
      }
    }
    recognition.onerror = () => {
      setVoiceError('Voice dictation could not capture audio.')
      setListening(false)
    }
    recognition.onend = () => {
      setListening(false)
    }

    recognitionRef.current = recognition
    setListening(true)
    recognition.start()
  }

  return (
    <div className="space-y-2 rounded-lg border border-slate-300 bg-slate-50 p-3 text-xs">
      <p className="font-bold text-[var(--color-ink-primary)]">{t('voiceInput.heading')}</p>
      <p className="text-[var(--color-ink-secondary)]">{t('voiceInput.privacyNotice')}</p>

      {!isSupported ? (
        <p className="font-semibold text-amber-900">{t('voiceInput.unsupported')}</p>
      ) : (
        <>
          <label className="flex cursor-pointer items-center gap-2 text-[var(--color-ink-primary)]">
            <input
              type="checkbox"
              checked={consentGiven}
              disabled={disabled}
              onChange={(e) => {
                const checked = e.target.checked
                setConsentGiven(checked)
                if (!checked && listening) {
                  recognitionRef.current?.stop()
                  setListening(false)
                }
              }}
              className="h-4 w-4"
            />
            <span>{t('voiceInput.consentLabel')}</span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={!consentGiven || disabled}
              onClick={handleToggleListening}
            >
              {listening ? (
                <>
                  <MicOff className="h-4 w-4" aria-hidden="true" />
                  <span>{t('voiceInput.stopButton')}</span>
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  <span>{t('voiceInput.startButton')}</span>
                </>
              )}
            </Button>
            {listening ? (
              <span className="font-semibold text-indigo-900">{t('voiceInput.listening')}</span>
            ) : null}
          </div>

          {voiceError ? <p className="font-semibold text-red-800">{voiceError}</p> : null}
        </>
      )}
    </div>
  )
}

import { describe, expect, it } from 'vitest'
import en from './en.json'
import hi from './hi.json'
import i18n from './index'

function collectLeafKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([key, value]) => {
    const next = prefix ? `${prefix}.${key}` : key
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return collectLeafKeys(value as Record<string, unknown>, next)
    }
    return [next]
  })
}

describe('i18n configuration and locale parity', () => {
  it('flags all Hindi strings for native-speaker review in hi.json _meta', () => {
    expect(hi._meta.reviewStatus).toBe('NEEDS_NATIVE_SPEAKER_REVIEW')
    expect(hi._meta.note.toLowerCase()).toContain('native')
  })

  it('has identical translation key trees between en.json and hi.json', () => {
    const { _meta: _unusedMeta, ...hiWithoutMeta } = hi
    void _unusedMeta

    const enKeys = collectLeafKeys(en).sort()
    const hiKeys = collectLeafKeys(hiWithoutMeta).sort()

    expect(hiKeys).toEqual(enKeys)
  })

  it('switches cleanly between English and Hindi', async () => {
    await i18n.changeLanguage('hi')
    expect(i18n.t('nav.doctor')).toBe('डॉक्टर')
    await i18n.changeLanguage('en')
    expect(i18n.t('nav.doctor')).toBe('Doctor')
  })
})

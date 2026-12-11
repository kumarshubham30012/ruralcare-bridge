import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'

// TODO(phase-3): remove
export function DevRoleSwitcher() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()

  if (!import.meta.env.DEV) {
    return null
  }

  return (
    <div className="flex items-center gap-2 rounded-lg border border-amber-400 bg-amber-50 px-2.5 py-1">
      <label htmlFor="dev-role-switcher" className="text-xs font-bold text-amber-950">
        {t('controls.devRoleLabel')}
      </label>
      <select
        id="dev-role-switcher"
        aria-label={t('controls.devRoleLabel')}
        value={location.pathname}
        onChange={(event) => {
          void navigate(event.target.value)
        }}
        className="min-h-12 rounded border border-amber-400 bg-white px-2 text-xs font-semibold text-slate-900"
      >
        <option value="/">{t('nav.landing')}</option>
        <option value="/patient">{t('nav.patient')}</option>
        <option value="/worker">{t('nav.worker')}</option>
        <option value="/doctor">{t('nav.doctor')}</option>
        <option value="/admin">{t('nav.admin')}</option>
        <option value="/login">{t('nav.login')}</option>
        <option value="/register">{t('nav.register')}</option>
      </select>
    </div>
  )
}

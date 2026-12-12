import { Bell } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type InAppNotificationRecord,
} from '../api/phase6Api'
import { useAuth } from '../auth/authContextState'
import { Button } from './ui'

export const NOTIFICATION_POLL_INTERVAL_MS = 30_000

export function NotificationBell() {
  const { t } = useTranslation()
  const { user, skipInitialFetch } = useAuth()
  const [open, setOpen] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const [notifications, setNotifications] = useState<InAppNotificationRecord[]>([])
  const [busy, setBusy] = useState(false)

  const refreshNotifications = useCallback(async () => {
    if (!user) return
    try {
      const data = await listNotifications()
      setUnreadCount(data.unreadCount)
      setNotifications(data.notifications)
    } catch {
      // Background polling failures stay silent so workspace flows are not blocked
    }
  }, [user])

  useEffect(() => {
    if (!user) return

    let active = true
    if (!skipInitialFetch) {
      void listNotifications()
        .then((data) => {
          if (!active) return
          setUnreadCount(data.unreadCount)
          setNotifications(data.notifications)
        })
        .catch(() => {
          // Background polling failures stay silent
        })
    }

    const timer = window.setInterval(() => {
      void refreshNotifications()
    }, NOTIFICATION_POLL_INTERVAL_MS)

    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [user, skipInitialFetch, refreshNotifications])

  if (!user) {
    return null
  }

  const handleToggleOpen = () => {
    const nextOpen = !open
    setOpen(nextOpen)
    if (nextOpen) {
      void refreshNotifications()
    }
  }

  const handleToggleRead = async (item: InAppNotificationRecord) => {
    setBusy(true)
    try {
      const updated = await markNotificationRead(item.id, !item.isRead)
      setNotifications((prev) => prev.map((n) => (n.id === updated.id ? updated : n)))
      setUnreadCount((prev) => (updated.isRead ? Math.max(0, prev - 1) : prev + 1))
    } finally {
      setBusy(false)
    }
  }

  const handleMarkAllRead = async () => {
    setBusy(true)
    try {
      await markAllNotificationsRead()
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, isRead: true, readAt: n.readAt ?? new Date().toISOString() })),
      )
      setUnreadCount(0)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={handleToggleOpen}
        aria-expanded={open}
        aria-label={`Notifications (${unreadCount} unread)`}
        className="inline-flex min-h-12 items-center gap-2 rounded-lg border border-[var(--color-border-strong)] bg-white px-3 text-sm font-semibold text-[var(--color-ink-primary)] hover:bg-[var(--color-surface-muted)]"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        <span>Notifications</span>
        <span
          data-testid="notification-unread-badge"
          className={`rounded-full px-2 py-0.5 text-xs font-bold ${
            unreadCount > 0 ? 'bg-red-700 text-white' : 'bg-slate-200 text-slate-800'
          }`}
        >
          {unreadCount}
        </span>
      </button>

      {open ? (
        <div
          role="region"
          aria-label="In-app notifications"
          className="absolute right-0 z-30 mt-2 w-80 max-w-[90vw] rounded-xl border border-[var(--color-border-strong)] bg-white p-3 shadow-lg"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-[var(--color-ink-primary)]">
                {t('notifications.heading')}
              </p>
              <p className="text-[11px] text-[var(--color-ink-secondary)]">
                {t('notifications.inAppOnlyNotice')}
              </p>
            </div>
            {unreadCount > 0 ? (
              <Button variant="ghost" disabled={busy} onClick={() => void handleMarkAllRead()}>
                Mark all read
              </Button>
            ) : null}
          </div>

          {notifications.length === 0 ? (
            <p className="py-4 text-center text-xs text-[var(--color-ink-secondary)]">
              No notifications yet.
            </p>
          ) : (
            <ul className="max-h-72 space-y-2 overflow-y-auto">
              {notifications.map((item) => (
                <li
                  key={item.id}
                  className={`rounded-lg border p-2.5 text-xs ${
                    item.isRead
                      ? 'border-slate-200 bg-slate-50 text-[var(--color-ink-secondary)]'
                      : 'border-[var(--color-brand-700)] bg-[var(--color-brand-50)] text-[var(--color-ink-primary)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-bold">{item.title}</p>
                    <span className="shrink-0 font-semibold uppercase">
                      {item.isRead ? 'Read' : 'Unread'}
                    </span>
                  </div>
                  <p className="mt-1 leading-snug">{item.plainMessage}</p>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span>{new Date(item.createdAtServer).toLocaleString()}</span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggleRead(item)}
                      className="font-semibold text-[var(--color-brand-800)] underline"
                    >
                      {item.isRead ? 'Mark unread' : 'Mark read'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  )
}

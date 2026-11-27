import { useEffect, useRef, useState } from 'react'
import FeedbackBanner from './FeedbackBanner.jsx'
import {
  markAllDriverNotificationsAsRead,
  markDriverNotificationAsRead,
} from '../services/driverNotifications.js'
import { translate, useLanguage } from '../LanguageContext.jsx'

function formatDate(timestamp, language) {
  const date = new Date(Number(timestamp))
  if (!Number.isFinite(date.getTime())) return ''
  return new Intl.DateTimeFormat(language === 'fil' ? 'fil-PH' : 'en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export default function NotificationPopover({
  uid,
  notifications,
  isLoading,
  loadError,
  onViewAll,
}) {
  const { language } = useLanguage()
  const [isOpen, setIsOpen] = useState(false)
  const [actionError, setActionError] = useState('')
  const [actionSuccess, setActionSuccess] = useState('')
  const [updatingId, setUpdatingId] = useState('')
  const [isMarkingAllRead, setIsMarkingAllRead] = useState(false)
  const containerRef = useRef(null)
  const unreadNotifications = notifications.filter((notification) => !notification.isRead)
  const unreadCount = unreadNotifications.length
  const latestNotifications = unreadNotifications.slice(0, 5)

  useEffect(() => {
    if (!isOpen) return undefined

    function handlePointerDown(event) {
      if (!containerRef.current?.contains(event.target)) setIsOpen(false)
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') setIsOpen(false)
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  async function markAsRead(notification) {
    const { id } = notification
    setActionError('')
    setUpdatingId(id)
    try {
      await markDriverNotificationAsRead(uid, notification)
    } catch (error) {
      console.error('Mark notification as read failed:', error)
      setActionError(`${translate('Unable to update this notification.', language)} ${error.message}`)
    } finally {
      setUpdatingId('')
    }
  }

  async function markAllAsRead() {
    setActionError('')
    setActionSuccess('')
    setIsMarkingAllRead(true)
    try {
      await markAllDriverNotificationsAsRead(uid, unreadNotifications)
      setActionSuccess('All notifications marked as read.')
    } catch (error) {
      console.error('Mark all notifications as read failed:', error)
      setActionError(`${translate('Unable to mark all notifications as read.', language)} ${error.message}`)
    } finally {
      setIsMarkingAllRead(false)
    }
  }

  return (
    <div className="notification-popover-wrap" ref={containerRef}>
      <button
        className="notification-bell"
        type="button"
        aria-label={unreadCount ? `${translate('Notifications', language)}, ${unreadCount} ${translate('unread', language)}` : translate('Notifications', language)}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={() => {
          setActionError('')
          setActionSuccess('')
          setIsOpen((open) => !open)
        }}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
          <path d="M10 21h4" />
        </svg>
        {unreadCount > 0 && (
          <span className="notification-badge" aria-hidden="true">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>
      {isOpen && (
        <section
          className="notification-popover"
          role="dialog"
          aria-label={translate('Notifications', language)}
        >
          <header className="notification-popover-header">
            <div>
              <strong>{translate('Notifications', language)}</strong>
              <span>{unreadCount ? `${unreadCount} ${translate('unread', language)}` : translate('You’re all caught up', language)}</span>
            </div>
            <div className="notification-popover-header-actions">
              {unreadCount > 0 && (
                <button
                  className="notification-mark-all"
                  type="button"
                  disabled={isMarkingAllRead || Boolean(updatingId)}
                  onClick={markAllAsRead}
                >
                  {isMarkingAllRead ? translate('Marking…', language) : translate('Mark all as read', language)}
                </button>
              )}
              <button type="button" aria-label={translate('Close notifications', language)} onClick={() => setIsOpen(false)}>
                ×
              </button>
            </div>
          </header>
          {loadError || actionError ? (
            <FeedbackBanner type="error" className="notification-popover-feedback">
              {actionError || loadError}
            </FeedbackBanner>
          ) : isLoading ? (
            <p className="notification-popover-empty">{translate('Loading notifications…', language)}</p>
          ) : (
            <>
              {actionSuccess && (
                <p className="notification-popover-success" role="status">{translate(actionSuccess, language)}</p>
              )}
              {latestNotifications.length ? (
                <div className="notification-popover-list">
                  {latestNotifications.map((notification) => (
                    <article
                      className="notification-popover-item is-unread"
                      key={notification.id}
                    >
                      <span className="notification-popover-dot" aria-hidden="true" />
                      <div className="notification-popover-copy">
                        <strong>{translate(notification.title || 'Notification', language)}</strong>
                        <p>{notification.message || ''}</p>
                        <time>{formatDate(notification.createdAt, language)}</time>
                        <button
                          type="button"
                          disabled={updatingId === notification.id || isMarkingAllRead}
                          onClick={() => markAsRead(notification)}
                        >
                          {updatingId === notification.id ? translate('Saving…', language) : translate('Mark as read', language)}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="notification-popover-empty">
                  {translate(notifications.length ? 'No unread notifications.' : 'No notifications yet.', language)}
                </p>
              )}
            </>
          )}
          <button
            className="notification-popover-footer"
            type="button"
            onClick={() => {
              setIsOpen(false)
              onViewAll()
            }}
          >
            {translate('View all notifications', language)}
          </button>
        </section>
      )}
    </div>
  )
}

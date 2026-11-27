import { useState } from 'react'
import FeedbackBanner from './FeedbackBanner.jsx'
import {
  markAllDriverNotificationsAsRead,
  markDriverNotificationAsRead,
} from '../services/driverNotifications.js'
import { translate, useLanguage } from '../LanguageContext.jsx'

function formatNotificationDate(timestamp, language) {
  const date = new Date(Number(timestamp))
  if (!Number.isFinite(date.getTime())) return { label: '', iso: undefined }
  return {
    label: new Intl.DateTimeFormat(language === 'fil' ? 'fil-PH' : 'en-PH', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date),
    iso: date.toISOString(),
  }
}

export default function NotificationsPage({ uid, notifications, isLoading, loadError }) {
  const { language } = useLanguage()
  const [actionError, setActionError] = useState('')
  const [actionSuccess, setActionSuccess] = useState('')
  const [updatingId, setUpdatingId] = useState('')
  const [isMarkingAllRead, setIsMarkingAllRead] = useState(false)
  const unreadCount = notifications.filter((notification) => !notification.isRead).length

  async function markAsRead(notification) {
    const { id } = notification
    setActionError('')
    setActionSuccess('')
    setUpdatingId(id)
    try {
      await markDriverNotificationAsRead(uid, notification)
      setActionSuccess('Notification marked as read.')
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
      await markAllDriverNotificationsAsRead(uid, notifications)
      setActionSuccess('All notifications marked as read.')
    } catch (error) {
      console.error('Mark all notifications as read failed:', error)
      setActionError(`${translate('Unable to mark all notifications as read.', language)} ${error.message}`)
    } finally {
      setIsMarkingAllRead(false)
    }
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{translate('ACCOUNT', language)}</p>
          <h1>{translate('Notifications', language)}</h1>
          <p className="page-subtitle">
            {unreadCount
              ? `${unreadCount} ${translate(unreadCount === 1 ? 'unread notification' : 'unread notifications', language)}.`
              : translate('You’re all caught up.', language)}
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            className="record-action-button notification-mark-all-page"
            disabled={isMarkingAllRead || Boolean(updatingId)}
            onClick={markAllAsRead}
          >
            {isMarkingAllRead ? translate('Marking…', language) : translate('Mark all as read', language)}
          </button>
        )}
      </div>
      {loadError && <FeedbackBanner type="error">{translate(loadError, language)}</FeedbackBanner>}
      {actionError && <FeedbackBanner type="error">{actionError}</FeedbackBanner>}
      {actionSuccess && <FeedbackBanner>{translate(actionSuccess, language)}</FeedbackBanner>}
      <article className="content-card notification-list" aria-live="polite">
        {isLoading ? <p className="record-table-state">{translate('Loading notifications…', language)}</p>
          : notifications.length ? notifications.map((notification) => {
            const date = formatNotificationDate(notification.createdAt, language)
            return (
              <div className={`notification-row${notification.isRead ? '' : ' is-unread'}`} key={notification.id}>
                <span className="notification-mark" aria-hidden="true">{notification.isRead ? '✓' : '•'}</span>
                <div className="notification-copy">
                  <strong>{translate(notification.title || 'Notification', language)}</strong>
                  <p>{notification.message || ''}</p>
                  <time dateTime={date.iso}>{date.label}</time>
                </div>
                {!notification.isRead && (
                  <button
                    type="button"
                    className="record-action-button notification-read-button"
                    disabled={updatingId === notification.id || isMarkingAllRead}
                    onClick={() => markAsRead(notification)}
                  >
                    {updatingId === notification.id ? translate('Saving…', language) : translate('Mark as read', language)}
                  </button>
                )}
              </div>
            )
          }) : <p className="record-table-state">{translate('No notifications yet.', language)}</p>}
      </article>
    </section>
  )
}

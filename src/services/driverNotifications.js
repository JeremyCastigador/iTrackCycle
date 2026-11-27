import { push, ref, update } from 'firebase/database'
import { realtimeDatabase } from '../firebase.js'

export function withDriverNotification(updates, uid, { title, message, type = 'account' }) {
  const notificationRef = push(ref(realtimeDatabase, `notifications/${uid}`))
  if (!notificationRef.key) {
    throw new Error('Unable to generate a notification ID for this account change.')
  }

  return {
    ...updates,
    [`notifications/${uid}/${notificationRef.key}`]: {
      title,
      message,
      type,
      isRead: false,
      createdAt: Date.now(),
    },
  }
}

export async function markDriverNotificationAsRead(uid, notification) {
  if (!notification?.id) {
    throw new Error('Cannot mark a notification as read without its ID.')
  }
  const readPath = notification.isAnnouncement
    ? `announcementReads/${uid}/${notification.id}`
    : `notifications/${uid}/${notification.id}/isRead`
  await update(ref(realtimeDatabase), { [readPath]: true })
}

export async function markAllDriverNotificationsAsRead(uid, notifications) {
  const updates = {}
  for (const notification of notifications) {
    if (!notification?.id || notification.isRead) continue
    const readPath = notification.isAnnouncement
      ? `announcementReads/${uid}/${notification.id}`
      : `notifications/${uid}/${notification.id}/isRead`
    updates[readPath] = true
  }
  if (!Object.keys(updates).length) return
  await update(ref(realtimeDatabase), updates)
}

import { useEffect, useState } from 'react'
import { onValue, ref } from 'firebase/database'
import { realtimeDatabase } from '../firebase.js'

export default function useDriverNotifications(uid) {
  const [personalResult, setPersonalResult] = useState(null)
  const [announcementResult, setAnnouncementResult] = useState(null)
  const [readResult, setReadResult] = useState(null)

  useEffect(() => {
    if (!uid) return undefined

    const subscriptions = [
      {
        path: `notifications/${uid}`,
        onValue: setPersonalResult,
        label: 'your notifications',
        kind: 'personal',
      },
      {
        path: 'announcements',
        onValue: setAnnouncementResult,
        label: 'admin announcements',
        kind: 'announcements',
      },
      {
        path: `announcementReads/${uid}`,
        onValue: setReadResult,
        label: 'announcement read status',
        kind: 'reads',
      },
    ]

    const unsubscribers = subscriptions.map(({ path, onValue: setValue, label, kind }) =>
      onValue(
        ref(realtimeDatabase, path),
        (snapshot) => {
          setValue({ uid, value: snapshot.val() ?? {}, error: '' })
        },
        (error) => {
          console.error(`Realtime Database read failed for ${label}:`, error)
          setValue({
            uid,
            value: {},
            error: `Unable to load ${label}. Check your connection and account permissions.`,
            kind,
          })
        },
      ),
    )

    return () => unsubscribers.forEach((unsubscribe) => unsubscribe())
  }, [uid])

  const personalIsCurrent = Boolean(uid) && personalResult?.uid === uid
  const announcementsAreCurrent = Boolean(uid) && announcementResult?.uid === uid
  const readsAreCurrent = Boolean(uid) && readResult?.uid === uid
  const personalValues = personalIsCurrent ? personalResult.value : {}
  const announcementValues = announcementsAreCurrent ? announcementResult.value : {}
  const readValues = readsAreCurrent ? readResult.value : {}

  const personalNotifications = Object.entries(personalValues)
    .filter(([, notification]) => notification && typeof notification === 'object')
    .map(([id, notification]) => ({ ...notification, id, isAnnouncement: false }))
  const announcements = Object.entries(announcementValues)
    .filter(([, announcement]) =>
      announcement &&
      typeof announcement === 'object' &&
      announcement.isPublished !== false &&
      announcement.isActive !== false,
    )
    .map(([id, announcement]) => ({
      ...announcement,
      id,
      isAnnouncement: true,
      isRead: readValues[id] === true,
      type: 'announcement',
    }))

  const notifications = [...personalNotifications, ...announcements]
    .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))
  const errors = [
    personalIsCurrent ? personalResult.error : '',
    announcementsAreCurrent ? announcementResult.error : '',
    readsAreCurrent ? readResult.error : '',
  ].filter(Boolean)

  return {
    notifications,
    isLoading: Boolean(uid) && !(personalIsCurrent && announcementsAreCurrent && readsAreCurrent),
    error: errors.join(' '),
  }
}

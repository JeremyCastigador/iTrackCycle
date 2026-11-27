import { useEffect, useState } from 'react'
import { onValue, ref } from 'firebase/database'
import { realtimeDatabase } from '../firebase.js'

const defaultSettings = {
  theme: 'light',
  language: 'en',
  notificationPreferences: {
    earningsReminders: true,
    expenseReminders: true,
    systemNotifications: true,
  },
}

export default function useDriverSettings(uid) {
  const [result, setResult] = useState(null)

  useEffect(() => {
    if (!uid) return undefined

    return onValue(
      ref(realtimeDatabase, `userSettings/${uid}`),
      (snapshot) => {
        const settings = snapshot.val() ?? {}
        setResult({
          uid,
          settings: {
            ...defaultSettings,
            ...settings,
            notificationPreferences: {
              ...defaultSettings.notificationPreferences,
              ...settings.notificationPreferences,
            },
          },
          error: '',
        })
      },
      (error) => {
        console.error('Driver settings read failed:', error)
        setResult({
          uid,
          settings: defaultSettings,
          error: 'Unable to load your settings. Check your connection and account permissions.',
        })
      },
    )
  }, [uid])

  const isCurrentUser = Boolean(uid) && result?.uid === uid
  return {
    settings: isCurrentUser ? result.settings : defaultSettings,
    isLoading: Boolean(uid) && !isCurrentUser,
    error: isCurrentUser ? result.error : '',
  }
}

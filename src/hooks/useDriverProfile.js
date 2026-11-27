import { useEffect, useState } from 'react'
import { onValue, ref } from 'firebase/database'
import { realtimeDatabase } from '../firebase.js'

export default function useDriverProfile(uid) {
  const [result, setResult] = useState(null)

  useEffect(() => {
    if (!uid) return undefined

    return onValue(
      ref(realtimeDatabase, `drivers/${uid}`),
      (snapshot) => {
        setResult({
          uid,
          profile: snapshot.val() ?? {},
          error: '',
        })
      },
      (error) => {
        console.error('Driver profile read failed:', error)
        setResult({
          uid,
          profile: {},
          error: 'Unable to load your driver profile. Check your connection and account permissions.',
        })
      },
    )
  }, [uid])

  const isCurrentUser = Boolean(uid) && result?.uid === uid
  return {
    profile: isCurrentUser ? result.profile : {},
    isLoading: Boolean(uid) && !isCurrentUser,
    error: isCurrentUser ? result.error : '',
  }
}

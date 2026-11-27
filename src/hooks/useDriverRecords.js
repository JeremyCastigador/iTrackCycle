import { useEffect, useState } from 'react'
import { onValue, ref } from 'firebase/database'
import { realtimeDatabase } from '../firebase.js'

function getReadErrorMessage(error, collection) {
  if (
    error.code === 'PERMISSION_DENIED' ||
    error.code === 'database/permission-denied' ||
    error.code === 'permission-denied'
  ) {
    return `Firebase denied access to ${collection}. The database only allows a signed-in driver to read records stored under their own UID. Sign out and back in; confirm the records are under your current UID.`
  }
  if (error.code === 'NETWORK_ERROR' || error.code === 'database/network-error') {
    return `Unable to connect to the database while loading ${collection}. Check your internet connection and try again.`
  }
  return `Unable to load ${collection}. Check your connection and account permissions.`
}

export default function useDriverRecords(uid, collection) {
  const [result, setResult] = useState(null)

  useEffect(() => {
    if (!uid) return undefined
    const recordsRef = ref(realtimeDatabase, `${collection}/${uid}`)
    const unsubscribe = onValue(
      recordsRef,
      (snapshot) => {
        const values = snapshot.val() ?? {}
        setResult({
          uid,
          collection,
          records: Object.entries(values)
            .filter(([, record]) => record && typeof record === 'object')
            .map(([id, record]) => ({ ...record, id })),
          error: '',
        })
      },
      (readError) => {
        console.error(`Realtime Database read failed for ${collection}:`, readError)
        setResult({
          uid,
          collection,
          records: [],
          error: getReadErrorMessage(readError, collection),
        })
      },
    )

    return unsubscribe
  }, [collection, uid])

  const hasCurrentResult = result?.uid === uid && result?.collection === collection
  return {
    records: hasCurrentResult ? result.records : [],
    isLoading: Boolean(uid) && !hasCurrentResult,
    error: hasCurrentResult ? result.error : '',
  }
}

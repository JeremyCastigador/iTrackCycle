import { useEffect, useState } from 'react'
import { onValue, ref } from 'firebase/database'
import { realtimeDatabase } from '../firebase.js'

const collections = ['drivers', 'vehicles', 'earnings', 'expenses', 'fuelRecords']

function flattenCollection(value) {
  return Object.entries(value ?? {}).flatMap(([uid, records]) =>
    Object.entries(records ?? {})
      .filter(([, record]) => record && typeof record === 'object')
      .map(([id, record]) => ({ ...record, id, uid })),
  )
}

function flattenDriverProfiles(value) {
  return Object.entries(value ?? {})
    .filter(([, profile]) => profile && typeof profile === 'object' && !Array.isArray(profile))
    .map(([uid, profile]) => ({ ...profile, id: uid, uid }))
}

export default function useAdminData(uid) {
  const [results, setResults] = useState(null)

  useEffect(() => {
    if (!uid) return undefined

    const nextResults = {}
    const unsubscribers = collections.map((collection) =>
      onValue(
        ref(realtimeDatabase, collection),
        (snapshot) => {
          nextResults[collection] = { value: snapshot.val() ?? {}, error: '' }
          setResults({ uid, collections: { ...nextResults } })
        },
        (error) => {
          console.error(`Admin read failed for ${collection}:`, error)
          nextResults[collection] = {
            value: {},
            error: `Unable to load ${collection}. Confirm that admin database rules are deployed.`,
          }
          setResults({ uid, collections: { ...nextResults } })
        },
      ),
    )

    return () => unsubscribers.forEach((unsubscribe) => unsubscribe())
  }, [uid])

  const data = results?.uid === uid ? results.collections : {}
  const drivers = flattenDriverProfiles(data.drivers?.value)
  const vehicles = flattenCollection(data.vehicles?.value)
  const earnings = flattenCollection(data.earnings?.value)
  const expenses = flattenCollection(data.expenses?.value)
  const fuelRecords = flattenCollection(data.fuelRecords?.value)
  const isLoading = Boolean(uid) && collections.some((collection) => !data[collection])
  const errors = collections.map((collection) => data[collection]?.error).filter(Boolean)

  return { drivers, vehicles, earnings, expenses, fuelRecords, isLoading, errors }
}

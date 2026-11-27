import { push, ref, update } from 'firebase/database'
import { realtimeDatabase } from '../firebase.js'
import { withDriverNotification } from './driverNotifications.js'

function requireRecordId(recordRef) {
  if (!recordRef.key) {
    throw new Error('Unable to generate a database record ID.')
  }
  return recordRef.key
}

export async function addDriverRecord(collection, uid, data) {
  const recordRef = push(ref(realtimeDatabase, `${collection}/${uid}`))
  const id = requireRecordId(recordRef)
  const label = recordLabel(collection)
  await update(
    ref(realtimeDatabase),
    withDriverNotification(
      { [`${collection}/${uid}/${id}`]: { ...data, createdAt: Date.now() } },
      uid,
      { title: `${label} added`, message: `A new ${label.toLowerCase()} was added to your account.` },
    ),
  )
  return id
}

export async function updateDriverRecord(collection, uid, record, data) {
  const label = recordLabel(collection)
  await update(
    ref(realtimeDatabase),
    withDriverNotification(
      {
        [`${collection}/${uid}/${record.id}`]: {
          ...data,
          updatedAt: Date.now(),
        },
      },
      uid,
      { title: `${label} updated`, message: `A ${label.toLowerCase()} in your account was updated.` },
    ),
  )
}

export async function deleteDriverRecord(collection, uid, record) {
  const label = recordLabel(collection)
  await update(
    ref(realtimeDatabase),
    withDriverNotification(
      { [`${collection}/${uid}/${record.id}`]: null },
      uid,
      { title: `${label} deleted`, message: `A ${label.toLowerCase()} was deleted from your account.` },
    ),
  )
}

export async function saveFuelRecord(uid, record, values, linkedExpense) {
  const fuelRef = record
    ? ref(realtimeDatabase, `fuelRecords/${uid}/${record.id}`)
    : push(ref(realtimeDatabase, `fuelRecords/${uid}`))
  const fuelId = record ? record.id : requireRecordId(fuelRef)
  const linkedExpenseId = record?.expenseId
  const expenseRef = linkedExpenseId
    ? ref(realtimeDatabase, `expenses/${uid}/${linkedExpenseId}`)
    : push(ref(realtimeDatabase, `expenses/${uid}`))
  const expenseId = linkedExpenseId || requireRecordId(expenseRef)
  const timestamp = Date.now()
  const updates = {
    [`fuelRecords/${uid}/${fuelId}`]: {
      vehicleId: values.vehicleId,
      expenseId,
      liters: values.liters,
      pricePerLiter: values.pricePerLiter,
      totalCost: values.totalCost,
      odometer:
        values.odometer === '' || values.odometer == null
          ? null
          : values.odometer,
      date: values.date,
      createdAt: record?.createdAt || timestamp,
      ...(record ? { updatedAt: timestamp } : {}),
    },
    [`expenses/${uid}/${expenseId}`]: {
      vehicleId: values.vehicleId,
      category: 'Fuel',
      amount: values.totalCost,
      date: values.date,
      time: values.time,
      description: 'Fuel purchase',
      receiptImage: values.receiptImage ?? linkedExpense?.receiptImage ?? '',
      receiptCloudinaryPublicId:
        values.receiptCloudinaryPublicId ??
        linkedExpense?.receiptCloudinaryPublicId ??
        '',
      createdAt: linkedExpense?.createdAt || timestamp,
      ...(record ? { updatedAt: timestamp } : {}),
    },
  }

  const label = record ? 'Fuel record updated' : 'Fuel record added'
  const message = record
    ? 'A fuel record and its linked expense were updated.'
    : 'A fuel record and its linked expense were added.'
  await update(
    ref(realtimeDatabase),
    withDriverNotification(updates, uid, { title: label, message }),
  )
  return { id: fuelId, expenseId }
}

export async function deleteFuelRecord(uid, record, allFuelRecords) {
  const updates = {
    [`fuelRecords/${uid}/${record.id}`]: null,
  }
  const isExpenseReferencedElsewhere = allFuelRecords.some(
    (fuelRecord) =>
      fuelRecord.id !== record.id && fuelRecord.expenseId === record.expenseId,
  )

  if (record.expenseId && !isExpenseReferencedElsewhere) {
    updates[`expenses/${uid}/${record.expenseId}`] = null
  }

  await update(
    ref(realtimeDatabase),
    withDriverNotification(updates, uid, {
      title: 'Fuel record deleted',
      message: 'A fuel record and its linked expense were deleted.',
    }),
  )
}

function recordLabel(collection) {
  const labels = {
    earnings: 'Earning',
    expenses: 'Expense',
    fuelRecords: 'Fuel record',
    vehicles: 'Vehicle',
  }
  return labels[collection] || 'Record'
}

import { get, push, ref, set, update } from 'firebase/database'
import { realtimeDatabase } from '../firebase.js'

function splitDisplayName(displayName = '') {
  const [firstName = '', ...lastNameParts] = displayName.trim().split(/\s+/)
  return {
    firstName,
    lastName: lastNameParts.join(' '),
  }
}

export async function ensureUserAccount(user, name = {}) {
  if (!user?.uid) {
    throw new Error('Cannot initialize an account without an authenticated user ID.')
  }

  const uid = user.uid
  const timestamp = Date.now()
  const adminRef = ref(realtimeDatabase, `adminUsers/${uid}`)
  const adminSnapshot = await get(adminRef)
  const adminAccount = adminSnapshot.val()

  if (adminAccount?.role === 'admin' && adminAccount.isActive === true) {
    await ensureAccountDefaults(uid, timestamp, 'admin')
    return 'admin'
  }

  const profileRef = ref(realtimeDatabase, `drivers/${uid}`)
  const profileSnapshot = await get(profileRef)
  const existingProfile = profileSnapshot.val()
  if (existingProfile?.isActive === false) {
    const error = new Error('This driver account has been deactivated. Contact an administrator for help.')
    error.code = 'account/deactivated'
    throw error
  }
  const displayName = splitDisplayName(user.displayName)
  const firstName = name.firstName?.trim() || existingProfile?.firstName || displayName.firstName
  const lastName = name.lastName?.trim() || existingProfile?.lastName || displayName.lastName

  if (!existingProfile || typeof existingProfile !== 'object') {
    await set(profileRef, {
      uid,
      role: 'driver',
      firstName,
      lastName,
      email: user.email || '',
      phoneNumber: user.phoneNumber || '',
      birthday: '',
      todaId: '',
      location: { barangay: '', city: '', province: '' },
      profileImage: user.photoURL || '',
      cloudinaryPublicId: '',
      createdAt: timestamp,
      updatedAt: timestamp,
      isActive: true,
    })
  } else {
    const profileUpdates = {}
    if (existingProfile.uid !== uid || existingProfile.role !== 'driver') {
      profileUpdates.uid = uid
      profileUpdates.role = 'driver'
    }
    if (existingProfile.email !== (user.email || '')) {
      profileUpdates.email = user.email || ''
    }
    if (Object.keys(profileUpdates).length) {
      await update(profileRef, { ...profileUpdates, updatedAt: timestamp })
    }
  }

  await ensureAccountDefaults(uid, timestamp, 'driver')
  return 'driver'
}

async function ensureAccountDefaults(uid, timestamp, role) {
  const settingsRef = ref(realtimeDatabase, `userSettings/${uid}`)
  const settingsSnapshot = await get(settingsRef)
  if (!settingsSnapshot.exists()) {
    await set(settingsRef, {
      theme: 'light',
      currency: 'PHP',
      language: 'en',
      dashboardLayout: role === 'admin' ? 'admin' : 'default',
      notificationPreferences: {
        earningsReminders: true,
        expenseReminders: true,
        systemNotifications: true,
      },
      updatedAt: timestamp,
    })
  }

  const notificationsRef = ref(realtimeDatabase, `notifications/${uid}`)
  const notificationsSnapshot = await get(notificationsRef)
  if (!notificationsSnapshot.exists()) {
    const notificationRef = push(notificationsRef)
    if (!notificationRef.key) {
      throw new Error('Unable to generate a welcome notification ID.')
    }
    await set(notificationRef, {
      title: role === 'admin' ? 'Admin Access Granted' : 'Welcome to iTrackCycle',
      message: role === 'admin'
        ? 'Welcome to iTrackCycle Admin Portal.'
        : 'Start recording your earnings and expenses.',
      type: 'system',
      isRead: false,
      createdAt: timestamp,
    })
  }
}

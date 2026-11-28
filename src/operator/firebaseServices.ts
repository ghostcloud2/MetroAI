import { getApps, initializeApp } from 'firebase/app'
import {
  browserLocalPersistence,
  browserSessionPersistence,
  connectAuthEmulator,
  getAuth,
  initializeAuth,
} from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'
import { firebaseConfigured } from './firebase'

export type Device = 'kiosk' | 'operator'

function initializeServices(device: Device) {
  if (!firebaseConfigured) throw new Error('Firebase is unavailable')

  const name = `metroai-${device}`
  const existing = getApps().find((app) => app.name === name)
  const app = existing ?? initializeApp(
    {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
      appId: import.meta.env.VITE_FIREBASE_APP_ID,
    },
    name,
  )

  const auth = existing ? getAuth(app) : initializeAuth(app, {
    persistence: device === 'kiosk' ? browserLocalPersistence : browserSessionPersistence,
  })
  const db = getFirestore(app)

  if (!existing && import.meta.env.DEV && import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true') {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099')
    connectFirestoreEmulator(db, '127.0.0.1', 8089)
  }

  return { app, auth, db }
}

const services = new Map<Device, ReturnType<typeof initializeServices>>()

export function firebaseServices(device: Device) {
  const existing = services.get(device)
  if (existing) return existing
  const current = initializeServices(device)
  services.set(device, current)
  return current
}

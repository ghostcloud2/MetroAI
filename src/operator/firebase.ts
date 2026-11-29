import { kioskAccess } from './access'

const emulatorRequested = import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true'
const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID

function allowsFirebaseEmulator(project: unknown, hostname: string | undefined) {
  return project === 'demo-metroai' &&
    (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]')
}

export const firebaseEmulated = emulatorRequested && allowsFirebaseEmulator(projectId, globalThis.location?.hostname)
const validProject = emulatorRequested ? firebaseEmulated : projectId !== 'demo-metroai'
export const firebaseConfigured = validProject && [
  import.meta.env.VITE_FIREBASE_API_KEY,
  import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId,
  import.meta.env.VITE_FIREBASE_APP_ID,
].every(Boolean)

/** Device authentication is established only through the managed kiosk enrollment page. */
export async function getKioskIdToken(): Promise<string | undefined> {
  if (!firebaseConfigured) return undefined

  const { firebaseServices } = await import('./firebaseServices')
  const { auth } = firebaseServices('kiosk')
  await auth.authStateReady()
  const result = await auth.currentUser?.getIdTokenResult()
  return result && kioskAccess(result.claims) ? result.token : undefined
}

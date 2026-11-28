import { kioskAccess } from './access'

export const firebaseConfigured = [
  import.meta.env.VITE_FIREBASE_API_KEY,
  import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  import.meta.env.VITE_FIREBASE_PROJECT_ID,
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

import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getAuth, type Auth, type UserRecord } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'

const projectId = 'demo-metroai'
const tenantId = 'metroai-demo'
const stationId = 'msheireb'

class DemoSetupError extends Error {}

function credentials(email: string | undefined, password: string | undefined) {
  if (!email || !/^[^\s@]+@example\.test$/i.test(email) || !password || password.length < 12) {
    throw new DemoSetupError('Each demo account needs an example.test email and a temporary password of at least 12 characters.')
  }
  return { email: email.toLowerCase(), password }
}

interface DemoAccount {
  uid: string
  email: string
  password: string
  claims: { tenantId: string; role: 'tenant-admin' | 'kiosk'; stationId?: string }
}

async function existingUser(auth: Auth, account: DemoAccount): Promise<UserRecord | undefined> {
  try {
    const user = await auth.getUser(account.uid)
    const claims = user.customClaims
    if (user.email?.toLowerCase() !== account.email || (claims && (
      claims.tenantId !== account.claims.tenantId || claims.role !== account.claims.role ||
      claims.stationId !== account.claims.stationId
    ))) {
      throw new DemoSetupError('A reserved demo account ID already belongs to a different assignment.')
    }
    return user
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'auth/user-not-found') {
      return undefined
    }
    throw error
  }
}

async function seed() {
  const { env } = process
  if (env.METROAI_DEMO_SEED !== '1' || env.FIREBASE_PROJECT_ID !== projectId ||
    env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
    env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8089') {
    throw new DemoSetupError('Seeding requires explicit consent and the dedicated MetroAI demo project on the local emulator ports.')
  }

  const operator: DemoAccount = {
    uid: 'metroai-demo-operator',
    ...credentials(env.METROAI_DEMO_OPERATOR_EMAIL, env.METROAI_DEMO_OPERATOR_PASSWORD),
    claims: { tenantId, role: 'tenant-admin' },
  }
  const kiosk: DemoAccount = {
    uid: 'metroai-demo-kiosk',
    ...credentials(env.METROAI_DEMO_KIOSK_EMAIL, env.METROAI_DEMO_KIOSK_PASSWORD),
    claims: { tenantId, role: 'kiosk', stationId },
  }

  if (operator.email === kiosk.email || operator.password === kiosk.password) {
    throw new DemoSetupError('Use different email addresses and temporary passwords for the two demo accounts.')
  }

  // The SDK needs neither cloud metadata nor production credentials for the loopback emulators.
  env.METADATA_SERVER_DETECTION = 'none'
  const app = initializeApp({ projectId }, 'metroai-demo-seed')
  try {
    const auth = getAuth(app)
    const db = getFirestore(app)
    const tenant = db.collection('tenants').doc(tenantId)
    const station = tenant.collection('stations').doc(stationId)
    const accounts = [operator, kiosk]
    const currentUsers = await Promise.all(accounts.map((account) => existingUser(auth, account)))

    for (const [index, account] of accounts.entries()) {
      if (currentUsers[index]) {
        await auth.updateUser(account.uid, { password: account.password })
      } else {
        await auth.createUser({ uid: account.uid, email: account.email, password: account.password })
      }
      await auth.setCustomUserClaims(account.uid, account.claims)
    }

    await db.runTransaction(async (transaction) => {
      const existingStation = await transaction.get(station)
      for (const account of accounts) {
        const { role, stationId: assignedStation } = account.claims
        transaction.set(tenant.collection('members').doc(account.uid), {
          role,
          active: true,
          ...(assignedStation ? { stationId: assignedStation } : {}),
        })
      }
      if (!existingStation.exists) {
        transaction.set(station, {
          name: 'Msheireb',
          active: true,
          revision: 1,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
          createdBy: operator.uid,
          updatedBy: operator.uid,
        })
      }
    })
  } finally {
    await deleteApp(app)
  }
}

try {
  await seed()
  process.stdout.write('Local Firebase demo assignments configured.\n')
} catch (error) {
  const message = error instanceof DemoSetupError
    ? error.message
    : 'Could not configure the demo. Check the local emulator processes and reserved demo assignments.'
  process.stderr.write(`${message}\n`)
  process.exitCode = 1
}

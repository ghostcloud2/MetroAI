import { getIdTokenResult, onIdTokenChanged, type User } from 'firebase/auth'
import { doc, onSnapshot } from 'firebase/firestore'
import { kioskAccess, operatorAccess, type KioskAccess, type OperatorAccess } from './access'
import { firebaseServices, type Device } from './firebaseServices'

export type StaffIdentity =
  | { state: 'checking' }
  | { state: 'out' }
  | { state: 'denied' }
  | { state: 'error' }
  | { state: 'active'; user: User; access: OperatorAccess | KioskAccess }

export function watchIdentity(device: Device, publish: (identity: StaffIdentity) => void) {
  const { auth, db } = firebaseServices(device)
  let generation = 0
  let unwatchMembership: (() => void) | undefined
  let unwatchStation: (() => void) | undefined

  const unwatchAuth = onIdTokenChanged(auth, async (user) => {
    const current = ++generation
    unwatchMembership?.()
    unwatchStation?.()
    unwatchMembership = undefined
    unwatchStation = undefined

    if (!user) {
      publish({ state: 'out' })
      return
    }
    publish({ state: 'checking' })

    try {
      const { claims } = await getIdTokenResult(user)
      if (generation !== current) return
      const access = device === 'kiosk' ? kioskAccess(claims) : operatorAccess(claims)
      if (!access) {
        publish({ state: 'denied' })
        return
      }

      unwatchMembership = onSnapshot(
        doc(db, 'tenants', access.tenantId, 'members', user.uid),
        { includeMetadataChanges: true },
        (snapshot) => {
          if (generation !== current) return
          unwatchStation?.()
          unwatchStation = undefined
          if (snapshot.metadata.fromCache) {
            publish({ state: 'checking' })
            return
          }
          const member = snapshot.data()
          const stationMatches = access.role !== 'kiosk' || member?.stationId === access.stationId
          if (member?.active !== true || member.role !== access.role || !stationMatches) {
            publish({ state: 'denied' })
            return
          }
          if (access.role !== 'kiosk') {
            publish({ state: 'active', user, access })
            return
          }

          publish({ state: 'checking' })
          unwatchStation = onSnapshot(
            doc(db, 'tenants', access.tenantId, 'stations', access.stationId),
            { includeMetadataChanges: true },
            (station) => {
              if (generation !== current) return
              if (station.metadata.fromCache) {
                publish({ state: 'checking' })
              } else {
                publish(station.data()?.active === true
                  ? { state: 'active', user, access }
                  : { state: 'denied' })
              }
            },
            () => {
              if (generation === current) publish({ state: 'error' })
            },
          )
        },
        () => {
          if (generation === current) publish({ state: 'error' })
        },
      )
    } catch {
      if (generation === current) publish({ state: 'error' })
    }
  }, () => publish({ state: 'error' }))

  return () => {
    ++generation
    unwatchMembership?.()
    unwatchStation?.()
    unwatchAuth()
  }
}

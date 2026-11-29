import { useEffect, useState } from 'react'
import type { KioskAccess } from './access'
import { firebaseConfigured } from './firebase'

export function useEnrolledKiosk(): KioskAccess | undefined {
  const [enrollment, setEnrollment] = useState<KioskAccess>()
  useEffect(() => {
    if (!firebaseConfigured) return

    let canceled = false
    let stop: (() => void) | undefined
    void import('./auth').then(({ watchIdentity }) => {
      if (canceled) return
      stop = watchIdentity('kiosk', (identity) => {
        setEnrollment(identity.state === 'active' && identity.access.role === 'kiosk'
          ? identity.access
          : undefined)
      })
    }).catch(() => {
      if (!canceled) setEnrollment(undefined)
    })

    return () => {
      canceled = true
      stop?.()
    }
  }, [])

  return enrollment
}

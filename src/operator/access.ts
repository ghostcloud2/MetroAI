export const operatorRoles = ['tenant-admin', 'operator'] as const
export type OperatorRole = (typeof operatorRoles)[number]
export type Role = OperatorRole | 'kiosk'

export interface OperatorAccess {
  tenantId: string
  role: OperatorRole
}

export interface KioskAccess {
  tenantId: string
  role: 'kiosk'
  stationId: string
}

const identifier = /^[a-z0-9][a-z0-9-]{0,63}$/

export function isIdentifier(value: unknown): value is string {
  return typeof value === 'string' && identifier.test(value)
}

export function operatorAccess(claims: Record<string, unknown>): OperatorAccess | null {
  const { tenantId, role } = claims
  if (!isIdentifier(tenantId) || (role !== 'tenant-admin' && role !== 'operator')) return null
  return { tenantId, role }
}

export function kioskAccess(claims: Record<string, unknown>): KioskAccess | null {
  const { tenantId, stationId, role } = claims
  if (!isIdentifier(tenantId) || !isIdentifier(stationId) || role !== 'kiosk') return null
  return { tenantId, stationId, role }
}

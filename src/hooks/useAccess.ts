import { useAuthStore } from '@/stores/auth.store'
import type { Privilege } from '@/constants/privileges'

export function useAccess() {
  const user = useAuthStore((state) => state.user)

  function requirePrivilege(requiredPrivileges: Privilege | readonly Privilege[]): boolean {
    if (!user?.isActive) {
      return false
    }

    const privileges: readonly string[] = typeof requiredPrivileges === 'string'
      ? [requiredPrivileges]
      : requiredPrivileges

    // Tak jak w backendzie wystarczy jedno z wymaganych uprawnien.
    return user.role.privileges.some((privilege) => privileges.includes(privilege.name))
  }

  return { requirePrivilege, isSuperadmin: user?.isActive && user.role.name === 'superadmin' }
}

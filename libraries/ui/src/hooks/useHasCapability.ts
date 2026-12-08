import { useMemo } from "react"
import { getMediaServerRole, hasCapability, MediaServerCapability, MediaServerRoleNames } from "@cardinalapps/access-control/src"

import { useAppSelector } from "./useAppSelector"
import { mediaServerUserSelectors } from "../store/slices/mediaServerUser"

type Roles = { role: string }[] | undefined

// A role this build does not know, say from a newer server, grants nothing here
const assignmentsOf = (roles: Roles) => roles?.flatMap((role) => getMediaServerRole(role.role as MediaServerRoleNames)?.capabilities ?? [])

/**
 * Checks if the current user has a capability. The result is memoized.
 */
export function useHasCapability(capability: MediaServerCapability) {
  const roles = useAppSelector(mediaServerUserSelectors.current)?.roles

  return useMemo(
    () => hasCapability<MediaServerCapability>(capability, assignmentsOf(roles)),
    [capability, roles],
  )
}

/**
 * The same check as a function, for a list whose capabilities vary (a page registry, a nav).
 */
export function useCapabilityCheck() {
  const roles = useAppSelector(mediaServerUserSelectors.current)?.roles

  return useMemo(() => {
    const assignments = assignmentsOf(roles)

    return (capability: MediaServerCapability) => hasCapability<MediaServerCapability>(capability, assignments)
  }, [roles])
}

export default useHasCapability

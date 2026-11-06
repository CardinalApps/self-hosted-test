import { useMemo } from "react"
import { getMediaServerRole, hasCapability, MediaServerCapability, MediaServerRoleNames } from "@cardinalapps/access-control/src"

import { useAppSelector } from "./useAppSelector"
import { mediaServerUserSelectors } from "../store/slices/mediaServerUser"

/**
 * Checks if the current user has a capability. The result is memoized.
 */
export function useHasCapability(capability: MediaServerCapability) {
  const roles = useAppSelector(mediaServerUserSelectors.current)?.roles

  return useMemo(
    // A role this build does not know, say from a newer server, grants nothing here
    () => hasCapability<MediaServerCapability>(
      capability,
      roles?.flatMap((role) => getMediaServerRole(role.role as MediaServerRoleNames)?.capabilities ?? []),
    ),
    [capability, roles],
  )
}

export default useHasCapability

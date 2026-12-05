import { useEffect } from 'react'

import { useAppDispatch } from '../../../../hooks/useAppDispatch'
import { useAppSelector } from '../../../../hooks/useAppSelector'
import useHasCapability from '../../../../hooks/useHasCapability'
import mediaServerAPI from '../../../../lib/mediaServer/mediaServerAPI'
import { useGetJobsQuery } from '../../../../store/apis/jobs'
import { indexingActions, indexingSelectors } from '../../../../store/slices/indexing'
import type { SSEIndexingUpdate } from '../../../../store/slices/indexing'
import { mediaServerSelectors } from '../../../../store/slices/mediaServer'

/**
 * What the server is busy with, for the header's activity icon: the indexing service's state and
 * progress (fetched on load, then kept by server events) and the active jobs, refetched when a
 * job's event arrives. Whether the account may read each comes with it.
 */
export default function useServerActivity() {
  const dispatch = useAppDispatch()
  const userCanReadIndexing = useHasCapability('Indexing.Read')
  const userCanReadJobs = useHasCapability('Jobs.Read')
  const indexingServiceState = useAppSelector(indexingSelectors.serverState)
  const numFilesFound = useAppSelector(indexingSelectors.filesFound)
  const numFilesIndexed = useAppSelector(indexingSelectors.filesIndexed)
  const numFilesSkipped = useAppSelector(indexingSelectors.filesSkipped)
  const numFilesErrored = useAppSelector(indexingSelectors.filesErrored)
  const latestEvent = useAppSelector(mediaServerSelectors.latestEvent)

  const {
    data: activeJobsResponse,
    refetch: refetchActiveJobs,
  } = useGetJobsQuery(
    { take: 9999, skip: 0, status: ['preparing', 'paused', 'running', 'in_queue'], order: 'ASC' },
    { skip: !userCanReadJobs },
  )
  const [activeJobs] = activeJobsResponse || []

  const indexingIsActive = indexingServiceState === 'paused' || indexingServiceState === 'indexing'
  const jobIsActive = !!activeJobs?.length

  /**
   * Refetch data when jobs trigger events on the server.
   */
  useEffect(() => {
    if (userCanReadJobs) {
      switch (latestEvent?.type) {
        case 'sse/job.preparing':
        case 'sse/job.started':
        case 'sse/job.resume':
        case 'sse/job.completed':
          refetchActiveJobs()
          break
      }
    }
  }, [latestEvent])

  /**
   * Fetch the current indexing state on page load.
   */
  useEffect(() => {
    mediaServerAPI('/index/state')
      .then((res) => {
        dispatch(indexingActions.setServerState(res as SSEIndexingUpdate))
      })
      .catch(() => {
        console.error('Could not fetch indexing state')
      })
  }, [])

  return {
    userCanReadIndexing,
    userCanReadJobs,
    indexingIsActive,
    activeJobs,
    jobIsActive,
    somethingIsActive: indexingIsActive || jobIsActive,
    // Files dealt with so far (indexed, errored or skipped), and found.
    filesDone: numFilesIndexed + numFilesErrored + numFilesSkipped,
    filesFound: numFilesFound,
  }
}

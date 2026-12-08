import Loading from '@cardinalapps/ui/src/components/layout/Loading'
import Icon from '@cardinalapps/ui/src/components/typography/Icon'

import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { JobStatus as JobStatusType } from '@cardinalapps/ui/src/store/apis/jobs'

import i18n from '../../i18n.json'

import './styles.css'

export type JobStatusProps = {
  status: JobStatusType,
}

function JobStatus({
  status,
}: JobStatusProps) {
  const t = useStrings(i18n)

  return (
    <div className={'jobStatus'}>
      {status === 'in_queue' &&
        <>
          <Icon fa="fas fa-hourglass-half" />
          <p className={'label'}>{t(`job.status.${status}`)}</p>
        </>
      }
      {status === 'preparing' &&
        <>
          <Loading size="xs" />
          <p className={'label'}>{t(`job.status.${status}`)}</p>
        </>
      }
      {status === 'running' &&
        <>
          <Loading size="xs" />
          <p className={'label'}>{t(`job.status.${status}`)}</p>
        </>
      }
      {status === 'paused' &&
        <>
          <Icon fa="fas fa-pause" />
          <p className={'label'}>{t(`job.status.${status}`)}</p>
        </>
      }
      {status === 'canceled' &&
        <>
          <Icon fa="fas fa-times" />
          <p className={'label'}>{t(`job.status.${status}`)}</p>
        </>
      }
      {status === 'completed' &&
        <>
          <Icon fa="fas fa-check" />
          <p className={'label'}>{t(`job.status.${status}`)}</p>
        </>
      }
      {status === 'errored' &&
        <>
          <Icon fa="fas fa-exclamation-circle" />
          <p className={'label'}>{t(`job.status.${status}`)}</p>
        </>
      }
    </div>
  )
}

export default JobStatus

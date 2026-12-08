import { useContext, useState } from 'react'
import clsx from 'clsx'

import { settingsSelectors } from '../../../../store/slices/settings'

import { formatWithCommas } from '../../../../lib/formatting/number'
import { CardinalApp } from '../../../../lib/env/cardinal'

import useContextAwareLink from '../../../../hooks/useContextAwareLink'
import type { ContextAwareLink } from '../../../../hooks/useContextAwareLink'
import { useAppSelector } from '../../../../hooks/useAppSelector'

import Popout from '../../../layout/Popout'
import Icon from '../../../typography/Icon'

import i18n from '../i18n'
import globalI18n from '../../../../i18n/global'
import { RouterContext } from '../../../../context/router'
import useServerActivity from './useServerActivity'

/**
 * Activity icon.
 */
const ActivityIcon = () => {
  const [isOpen, setIsOpen] = useState(false)
  const { Link } = useContext(RouterContext)
  const { lang, open_apps_in_new_tab } = useAppSelector(settingsSelectors.current)
  const contextAwareIndexingLink = useContextAwareLink(CardinalApp.ADMIN, '/indexing')
  const contextAwareJobsLink = useContextAwareLink(CardinalApp.ADMIN, '/jobs')
  const {
    userCanReadIndexing,
    userCanReadJobs,
    indexingIsActive,
    activeJobs,
    jobIsActive,
    somethingIsActive,
    filesDone,
    filesFound,
  } = useServerActivity()

  /**
   * Create a context aware link to one of the admin app's pages.
   */
  const contextAwareLink = (link: ContextAwareLink, children) => {
    // Nothing to link to over a relayed connection, so the row reads as plain text
    if (!link.path) {
      return children
    }

    if (link.internal) {
      return (
        <Link to={link.path} target={open_apps_in_new_tab ? '_blank' : '_self'}>
          {children}
        </Link>
      )
    }

    return (
      <a href={link.path} target={open_apps_in_new_tab ? '_blank' : '_self'}>
        {children}
      </a>
    )
  }

  const indexingLink = (children) => contextAwareLink(contextAwareIndexingLink, children)

  const jobsLink = (children) => contextAwareLink(contextAwareJobsLink, children)

  return (
    <Popout
      open={isOpen}
      onClose={() => setIsOpen(false)}
      position="tc"
      origin="bm"
      offset={10}
      title={i18n['activity-icon.title'][lang]}
      trigger={
        <button
          className={clsx('popout-icon-trigger', { open: isOpen })}
          type="button"
          title={i18n['activity-icon.title'][lang]}
          onClick={() => setIsOpen((o) => !o)}
        >
          <Icon
            fa={`fas fa-bolt`}
            style={somethingIsActive ? { color: 'var(--accent-color)', animation: 'iconPulse 3s infinite' } : {}}
          />
        </button>
      }
    >
      <section className="activity-popout">
        {!somethingIsActive &&
          <div className="no-activity">
            {i18n['activity.none'][lang]}
          </div>
        }

        {/* Indexing activity */}
        {userCanReadIndexing && !!indexingIsActive &&
          <div className="activity">
            {indexingLink(
              <>
                <span className="name">{i18n['activity.indexing.name'][lang]}</span>
                <span className="status">{formatWithCommas(filesDone) + '/' + formatWithCommas(filesFound)}</span>
              </>,
            )}
          </div>
        }

        {/* Job activity */}
        {userCanReadJobs && !!jobIsActive && activeJobs.map((job) => {
          return (
            <div key={job?.jobId} className="activity">
              {jobsLink(
                <>
                  {/* A job type added on the server before it is named here still says something */}
                  <span className="name">{globalI18n[`job.${job?.type}.name`]?.[lang] ?? job?.type}</span>
                  <span className="status">{globalI18n[`job.status.${job?.status}`]?.[lang]}</span>
                </>,
              )}
            </div>
          )
        })}
      </section>
    </Popout>
  )
}

export default ActivityIcon

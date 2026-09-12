import i18n from './i18n'

import clearCachedStore from '../../../store/utils/clearCachedStore'

import crashImage from '../../../../public/crash.jpg'

import './CrashError.css'

/**
 * Fallback UI for error boundaries. Rendered in place of a React subtree that has
 * crashed, so it must not depend on the store, the router, or anything else that
 * may be the reason the subtree crashed.
 */
const CrashError = () => {
  /*
   * The cached store is the likeliest thing to have brought the subtree down, in particular right
   * after a deploy, when the tab has one bundle's state and another bundle's reducers. Forgetting it
   * is cheap and keeps the user signed in, since the tokens are stored separately.
   */
  const reset = () => {
    clearCachedStore()
    window.location.reload()
  }

  return (
    <div className="crash-error">
      <img src={crashImage} alt={i18n['crash-error.img-alt']['en']} />
      <p>{i18n['crash-error.message']['en']}</p>
      <button type="button" className="crash-error-reset" onClick={reset}>
        {i18n['crash-error.reset']['en']}
      </button>
    </div>
  )
}

export default CrashError

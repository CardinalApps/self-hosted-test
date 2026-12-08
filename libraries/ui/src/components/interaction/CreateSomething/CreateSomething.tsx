import { useState, useEffect, PropsWithChildren } from 'react'
import { useSelector } from 'react-redux'

import Button from '../Button'
import Popout from '../../layout/Popout'

import { settingsSelectors } from '../../../store/slices/settings'

import i18n from './i18n'

import './CreateSomething.css'

// Enough room for the field label to stay on one line above the input
const POPOUT_WIDTH = 280

type CreateSomethingProps = {
  initiallyOpen?: boolean,
  onChange?: (value) => void,
  onSubmit?: (value) => void,
  rtkResult?: Record<string, unknown>,
  placeholder?: string,
  fieldLabel?: string,
  submitLabel?: string,
}

/**
 * A big button that prompts the user for the name of something new.
 *
 * The form opens above the button, because the button is meant to live in the
 * bottom corner of a page.
 */
const CreateSomething = ({
  initiallyOpen = false,
  onChange,
  onSubmit,
  rtkResult,
  placeholder,
  fieldLabel,
  submitLabel,
}: PropsWithChildren<CreateSomethingProps>) => {
  const { lang } = useSelector(settingsSelectors.current)
  const [show, setShow] = useState(initiallyOpen)
  const [value, setValue] = useState('')

  /**
   * Handle form submit.
   */
  const handleSubmit = (e) => {
    e.stopPropagation()
    e.preventDefault()

    onSubmit?.(value)
  }

  /**
   * Propagate value on change.
   */
  useEffect(() => {
    onChange?.(value)
  }, [value])

  /**
   * Automaticlly clear after async API call.
   */
  useEffect(() => {
    if (rtkResult?.isSuccess) {
      setValue('')
    }
  }, [rtkResult])

  return (
    <Popout
      className="create-something"
      innerClassName="create-something-form"
      open={show}
      onClose={() => setShow(false)}
      origin="tr"
      position="br"
      offset={15}
      width={POPOUT_WIDTH}
      trigger={(
        <button type="button" className="create-something-button" data-testid="create-something-button" onClick={() => setShow(!show)}>
          {
            show
              ? <i className="icon fas fa-minus" />
              : <i className="icon fas fa-plus" />
          }
        </button>
      )}
    >
      <form onSubmit={handleSubmit}>
        <label>
          <span className="create-something-text-label">{fieldLabel || i18n['default-field-label'][lang]}</span>
          <input type="text" name="name" data-testid="create-something-input" value={value} onChange={(e) => setValue(e.target.value)} placeholder={placeholder} />
        </label>
        <Button type="submit" data-testid="create-something-submit">{submitLabel || i18n['default-submit-label'][lang]}</Button>
      </form>
    </Popout>
  )
}

export default CreateSomething

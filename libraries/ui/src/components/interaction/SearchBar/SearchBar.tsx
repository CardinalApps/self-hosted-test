import { useState } from 'react'
import type { KeyboardEvent, PropsWithChildren } from 'react'
import clsx from 'clsx'

import Icon from '../../typography/Icon'
import { captureFeature, TelemetryFeature } from '../../../lib/telemetry'

import './SearchBar.css'

type SearchBarProps = {
  size?: 'l' | 'm',
  placeholder?: string,
  /** Supply to control the input. Leave undefined to let the bar own the value. */
  value?: string,
  onChange?: (e, value) => void,
  /** Fires when the user presses Enter. */
  onSubmit?: (value: string) => void,
}

/**
 * Allows the user to input search queries.
 */
const SearchBar = ({
  size = "m",
  placeholder = 'Search',
  value,
  onChange = () => {},
  onSubmit,
}: PropsWithChildren<SearchBarProps>) => {
  const [internalQuery, setInternalQuery] = useState('')
  const query = value !== undefined ? value : internalQuery

  const handleChange = (e) => {
    setInternalQuery(e.target.value)
    onChange(e, e.target.value)
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      captureFeature(TelemetryFeature.SEARCH)
      onSubmit?.(e.currentTarget.value)
    }
  }

  return (
    <div className={clsx('search-bar', `size-${size}`)}>
      <label>
        <Icon fa="fas fa-search" />
        <input
          type="search"
          name="query"
          value={query}
          placeholder={placeholder}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
        />
      </label>
    </div>
  )
}

export default SearchBar

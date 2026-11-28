import { useEffect, useState } from 'react'

/**
 * Returns an object that contains the `clickedOutside` boolean, and a `reset`
 * function that can be used to reset the clickedOutside listener.
 *
 * @param {string|object} selector - Use a string for a CSS selector, or a ref.
 */
export default function useClickOutside(selector, escToClose = true) {
  const [clickedOutside, setClickedOutside] = useState(false)

  const onEsc = (e) => {
    if (e.key === 'Escape') {
      setClickedOutside(true)
    }
  }

  // The path is fixed when dispatch starts, so it still holds a target that a re-render detached
  const onClickOutside = (e: MouseEvent) => {
    const path = e.composedPath()

    if (typeof selector === 'string') {
      if (!path.some((node) => node instanceof Element && node.matches(selector))) {
        setClickedOutside(true)
      }
    } else if (selector?.current) {
      if (!path.includes(selector.current)) {
        setClickedOutside(true)
      }
    }
  }

  const resetClickOutside = () => {
    setClickedOutside(false)
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      if (escToClose) document.addEventListener('keydown', onEsc)
      document.addEventListener('click', onClickOutside)
    }, 0)

    return () => {
      clearTimeout(timer)
      if (escToClose) document.removeEventListener('keydown', onEsc)
      document.removeEventListener('click', onClickOutside)
    }
  }, [])

  return { clickedOutside, resetClickOutside }
}

import { useEffect } from 'react'

import { useAppDispatch } from '../../../hooks/useAppDispatch'
import { useAppSelector } from '../../../hooks/useAppSelector'
import { layoutActions, layoutSelectors } from '../../../store/slices/layout'

export type ToolbarValues = Record<string, unknown>

type ToolbarStateOptions = {
  // The toolbar's key in `layout.toolbarValues`.
  name: string | undefined,
  // What the toolbar starts with and what Reset puts back.
  defaults: ToolbarValues | undefined,
  // The virtual view whose scroll point Reset clears.
  virtualViewName?: string,
}

/**
 * The writes a toolbar makes to `layout.toolbarValues`: one value changed over the values an item
 * passes (`change`) or the saved ones (`set`), on top of the defaults for any never set; and Reset,
 * which writes the defaults back and clears the view's scroll point.
 */
export const useToolbarActions = ({ name, defaults, virtualViewName }: ToolbarStateOptions) => {
  const dispatch = useAppDispatch()
  const { [name ?? '']: values } = useAppSelector(layoutSelectors.toolbarValues)

  const change = (slug: string, value: unknown, current: ToolbarValues | undefined) => {
    dispatch(layoutActions.setToolbarValues({
      name: name as string,
      values: {
        ...defaults,
        ...current,
        [slug]: value,
      },
    }))
  }

  const set = (slug: string, value: unknown) => change(slug, value, values)

  const reset = () => {
    dispatch(layoutActions.setToolbarValues({ name: name as string, values: defaults ?? {} }))
    if (virtualViewName) {
      dispatch(layoutActions.resetScrollPoint(virtualViewName))
    }
  }

  return { values: values as ToolbarValues | undefined, change, set, reset }
}

/**
 * A toolbar's saved values, seeded once with its defaults when it has none (so a sort chosen in one
 * build of an app holds in the other), and the actions that change them.
 */
export const useToolbarState = (options: ToolbarStateOptions) => {
  const dispatch = useAppDispatch()
  const actions = useToolbarActions(options)

  useEffect(() => {
    dispatch(layoutActions.initToolbarValues({ name: options.name as string, values: options.defaults ?? {} }))
  }, [])

  return actions
}

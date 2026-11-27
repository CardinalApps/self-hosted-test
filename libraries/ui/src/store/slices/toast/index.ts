import { createSlice, PayloadAction } from '@reduxjs/toolkit'
import { v4 as uuid } from 'uuid'

import { globalActions } from '../../constants/actions'

import { STORE_KEY } from './constants'

export type Toast = {
  toastId: string,
  title: string,
  // Rendered as text
  body?: string,
  /* Rendered as markup, so only ever the app's own copy with every interpolated value escaped
     (escapeHtml). Ignored when `body` is set. */
  trustedHtmlBody?: string,
  ttl?: number,
  type?: 'danger' | 'warning' | 'success',
  showClose?: boolean,
}

type ToastSliceState = {
  queue: Toast[],
}

const initialState: ToastSliceState = {
  queue: [],
}

const toastSlice = createSlice({
  name: STORE_KEY,
  initialState,
  reducers: {
    addToQueue: (state, { payload }: PayloadAction<Omit<Toast, "toastId">>) => {
      state.queue = [...state.queue, { toastId: uuid(), ...payload }]
    },
    removeFromQueue: (state, { payload }: PayloadAction<string>) => {
      state.queue = state.queue.filter((toast) => toast.toastId !== payload)
    },
    flushQueue: (state) => {
      state.queue = []
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(globalActions.RESET, () => {
        return { ...initialState }
      })
  },
  selectors: {
    queue: (state) => state.queue,
    numInQueue: (state) => state.queue.length,
  },
})

export const toastSelectors = toastSlice.selectors
export const toastActions = toastSlice.actions

export default toastSlice

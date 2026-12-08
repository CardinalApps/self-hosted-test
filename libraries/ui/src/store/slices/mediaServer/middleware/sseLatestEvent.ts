import { createListenerMiddleware } from '@reduxjs/toolkit'

import { mediaServerActions } from '..'

const sseLatestEventMiddleware = createListenerMiddleware()

/**
 * Set the latest server side event in the store.
 */
sseLatestEventMiddleware.startListening({
  predicate: (action) => {
    return action.type.includes('sse/')
  },
  effect: async (action, listenerApi) => {
    listenerApi.dispatch(mediaServerActions.setLatestEvent(action))
  },
})

export default sseLatestEventMiddleware

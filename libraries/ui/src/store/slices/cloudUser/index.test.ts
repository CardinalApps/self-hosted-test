import { describe, it, expect } from 'vitest'

import cloudUserSlice, { cloudUserActions } from './index'
import cloudUserLogout from './thunks/logout'

const reducer = cloudUserSlice.reducer
// getSelectors() gives selectors that read the slice state directly, without a
// root store to inject the reducer into.
const selectors = cloudUserSlice.getSelectors()
const freshState = () => reducer(undefined, { type: '@@INIT' })

describe('cloudUser slice', () => {
  it('reports an unconfirmed email by default', () => {
    expect(selectors.confirmedEmail(freshState())).toBe(false)
  })

  it('reflects a confirmed email from the fetched user', () => {
    const state = reducer(freshState(), cloudUserActions.setUserData({ confirmedEmail: true }))

    expect(selectors.confirmedEmail(state)).toBe(true)
  })

  // setUserData replaces the whole user, so a payload without the field must
  // not read as confirmed.
  it('treats a missing confirmedEmail as unconfirmed', () => {
    const state = reducer(freshState(), cloudUserActions.setUserData({ publicName: 'Someone' }))

    expect(selectors.confirmedEmail(state)).toBe(false)
  })
})

/*
 * `loggedIn: null` means the app has not asked the server yet, and the apps answer it by
 * bootstrapping: refresh the cookie, then fetch the user. Signing out is an answer, so it belongs
 * at `false` — landing back on `null` sends that bootstrap around again, and against a credential
 * the server keeps refusing it never settles.
 */
describe('cloudUser slice signed-out state', () => {
  const signedIn = () => reducer(freshState(), cloudUserActions.setLoggedIn(true))

  it('starts out not knowing whether anyone is signed in', () => {
    expect(selectors.loggedIn(freshState())).toBe(null)
  })

  it('reports a known signed-out session after logging out', () => {
    const state = reducer(signedIn(), { type: cloudUserLogout.fulfilled.type })

    expect(selectors.loggedIn(state)).toBe(false)
  })

  it('reports a known signed-out session when the logout call fails', () => {
    const state = reducer(signedIn(), { type: cloudUserLogout.rejected.type })

    expect(selectors.loggedIn(state)).toBe(false)
  })

  // cloudLogout() dispatches this action by its string, without importing the thunk
  it('answers the action cloudLogout dispatches by hand', () => {
    const state = reducer(signedIn(), { type: 'cloudUser/logout/fulfilled' })

    expect(selectors.loggedIn(state)).toBe(false)
  })

  it('drops the user it was holding', () => {
    const withUser = reducer(signedIn(), cloudUserActions.setUserData({ publicName: 'Someone' }))
    const state = reducer(withUser, { type: cloudUserLogout.fulfilled.type })

    expect(selectors.current(state).publicName).toBe('')
  })
})

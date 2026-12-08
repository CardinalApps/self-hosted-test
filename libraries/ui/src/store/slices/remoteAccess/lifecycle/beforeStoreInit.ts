import { RootState } from '../../..'

/*
 * Nothing about how a server was reached survives a reload. The plan is a snapshot the matchmaker
 * only vouches for seconds at a time, and the walk's verdict is about a network the browser may not
 * even be on any more — a laptop that closed the tab offline and opened it on the LAN would
 * otherwise be told its server is unreachable without anything re-checking.
 */
export default function beforeStoreInit(state: RootState) {
  if (state.remoteAccess) {
    state.remoteAccess = {}
  }
}

// This module is served in the public bridge. Its entire import tree is pure math.
// No page, image decoder, upload state, network fetch or storage is reachable here.
import {publicActions} from '../lib/public-actions.js'
export function registerActions(actions) {
  for (const entry of publicActions()) {
    actions.register({...entry,availability:'bridge',callerOrigins:['*']})
  }
}

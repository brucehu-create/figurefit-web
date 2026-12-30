import {solve, sample, printReading, printDecision, normalize} from './lib/engine.js'

// Only the numeric projection of the last valid local layout is visible here.
// Raster buffers, upload controls and filenames are never part of this state.
let pageState=sample()
let valid=true
export const App=Object.freeze({
  publish(panels,settings) {
    pageState=normalize(panels,settings)
    valid=true
  },
  invalidate() {valid=false},
  inspect() {
    return valid ? printReading(solve(pageState.panels,pageState.settings)) : {ok:false,reason:'Finish editing the current measurements first.'}
  },
  compare() {
    return valid ? printDecision(solve(pageState.panels,pageState.settings)) : {ok:false,reason:'Finish editing the current measurements first.'}
  }
})

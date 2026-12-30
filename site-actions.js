import {App} from './script.js'
import {emptySchema, publicActions} from './lib/public-actions.js'

export function registerActions(actions) {
  for (const entry of publicActions()) actions.register(entry)
  actions.register({
    name:'inspect_sheet',effect:'read',inputSchema:emptySchema(),
    description:'Check current measurements for print failures. To choose a grid call layout_planner instead.',
    execute:()=>App.inspect()
  })
  actions.register({
    name:'compare_grids',effect:'read',
    inputSchema:emptySchema(),
    description:'Compare the current panels across the standard widths and the chosen width. Returns the best checked grid, if any, and reasons for rejection. Does not apply a layout.',
    execute:()=>App.compare()
  })
}

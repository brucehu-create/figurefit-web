import {test} from 'node:test'
import assert from 'node:assert/strict'
import {App} from '../script.js'
import {validateUnits} from '../lib/receipts.js'
import {sample} from '../lib/engine.js'

test('Model units are checked against the physical quantities, including swapped pt and ppi',()=>{
  const now=App.inspect(), best=App.compare()
  assert.equal(best.suggested.lowestPpi,300)
  assert.equal(best.suggested.smallestKnownPt,9.525)
  assert.equal(best.tested,8)
  assert.equal(best.passed,3)
  assert.doesNotMatch(best.verified,/54.6|418.68/)
  assert.equal(validateUnits('76.2 mm, 9.525 ppi',now,best).mismatch,true)
  assert.equal(validateUnits('300 pt is the label size.',now,best).mismatch,true)
  assert.equal(validateUnits('76.2 mm and 300 ppi, 9.53 pt.',now,best).mismatch,false)
  assert.equal(validateUnits('版宽 172 毫米，最小字号 9.525 磅，300 ppi。',now,best).mismatch,false)
  assert.equal(validateUnits('图宽 9.525 毫米',now,best).mismatch,true)
  assert.equal(validateUnits('No measurements',now,best).count,0)
})
test('Incomplete panels and incompatible constraints never produce an agent recommendation',()=>{
  const {panels,settings}=sample()
  try{
    App.publish(panels.map(p=>({...p,type:null})),settings)
    assert.equal(App.compare().suggested,null)
    assert.equal(App.compare().unknownText,true)
    App.publish(panels.map(p=>({...p,w:420})),settings)
    assert.equal(App.compare().suggested,null)
    assert.equal(App.compare().passed,0)
    assert.match(App.compare().verified,/No layout/)
  }finally{App.publish(panels,settings)}
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {sample,solve,bounds,normalize,applyPlan,calculateFit,inspection,layoutReport,exampleProof,minimumSourcePixels} from '../lib/engine.js'
import {plateSVG} from '../lib/io.js'

test('A high density masks undersized type, then two centered columns pass',()=>{
  const {panels,settings}=sample()
  const {limits,current,best}=solve(panels,settings)
  assert.deepEqual([limits.lo,limits.hi],[56,76.2])
  assert.deepEqual([current.width,current.ppi,current.knownPt,current.status],[40,571.5,5,'fail'])
  assert.deepEqual([best.cols,best.sheet,best.width,best.ppi,best.knownPt],[2,172,76.2,300,9.525])
  assert.ok(Math.abs(best.left-7.8)<1e-9)
  const revised=solve(panels,applyPlan(settings,best))
  assert.deepEqual(revised.current,best)
  const overfull=solve(panels,{...settings,sheet:172})
  assert.deepEqual(overfull.current.failures,['density'])
  assert.equal(overfull.current.width,84)
})
test('The public six-number calculation refuses extra fields and preserves boundary decisions',()=>{
  const numbers={pixels:900,placedMm:40,referenceMm:72,sourcePt:9,minimumPt:7,targetPpi:300}
  const answer=calculateFit(numbers)
  assert.deepEqual([answer.textFits,answer.densityFits,answer.placedPt,answer.effectivePpi],[false,true,5,571.5])
  assert.equal(calculateFit({...numbers,placedMm:56}).textFits,true)
  assert.equal(calculateFit({...numbers,placedMm:76.2}).densityFits,true)
  assert.equal(calculateFit({...numbers,placedMm:76.20001}).densityFits,false)
  assert.equal(calculateFit({...numbers,sourcePt:0}).textFits,null)
  for (const bad of [null,[],{}, {...numbers,sourcePt:null},{...numbers,sourcePt:-1},{...numbers,pixels:900.5},
    {...numbers,name:'private.png'}, {...numbers,placedMm:'40'}, {...numbers,targetPpi:NaN},{...numbers,minimumPt:Infinity}]) {
    assert.equal(calculateFit(bad).ok,false)
  }
})
test('Unknown labels can never pass silently, unlike a verified image with no embedded type',()=>{
  const {panels,settings}=sample()
  const chosen={...settings,mode:'fit',cols:1}
  let result=solve([{...panels[0],type:null}],chosen)
  assert.equal(result.current.status,'unknown')
  assert.equal(result.best,null)
  result=solve([{...panels[0],type:0}],chosen)
  assert.equal(result.current.status,'pass')
  assert.equal(result.current.knownPt,null)
  assert.equal(inspection(result).panels[0].placedPt,null)
})
test('Type and density conflict across different panels even when each would fit alone',()=>{
  const {panels,settings}=sample()
  panels[0].w=480
  panels[0].type=18
  const result=solve(panels,settings)
  assert.deepEqual(result.limits.textIds,['B','C','D'])
  assert.deepEqual(result.limits.rasterIds,['A'])
  assert.equal(result.best,null)
  assert.ok(result.limits.hi<result.limits.lo)
  assert.equal(minimumSourcePixels(result.limits.lo,settings.minPpi),662)
})
test('Mixed aspect ratios: reserve the tallest cell per row and never crop an image',()=>{
  const {panels,settings}=sample()
  panels[0].h=990
  const result=solve(panels.slice(0,3),settings)
  assert.equal(result.current.rows,2)
  assert.equal(result.current.usedHeight,82)
  assert.equal(result.current.cells[2].y,58)
  assert.equal(result.current.cells[2].height,24)
  assert.equal(solve(panels,{...settings,height:40}).best,null)
})
test('Numeric reports drop private metadata and reproduce the complete calculation',()=>{
  const {panels,settings}=sample()
  panels[0].file='confidential.png'
  panels[1].bytes='sensitive'
  settings.key='unused'
  const result=solve(panels,settings)
  const report=layoutReport(result)
  assert.doesNotMatch(JSON.stringify(report),/confidential|sensitive|unused|data:image/)
  assert.deepEqual(solve(report.source.panels,report.source.settings),result)
  assert.deepEqual(exampleProof().current,report.current)
  assert.throws(()=>normalize([],{...settings,cols:0}))
  assert.throws(()=>normalize(panels,{...settings,gap:12,sheet:25,cols:4}))
  assert.throws(()=>normalize(panels.map(p=>({...p,w:-45})),settings))
})
test('SVG preserves mm geometry, nominal 9 point letters and a single raster per panel',()=>{
  const {panels,settings}=sample()
  const plan=solve(panels,settings).best
  const result=solve(panels,applyPlan(settings,plan))
  const svg=plateSVG(result,panels.map(()=>'data:image/png;base64,AA=='))
  assert.match(svg,/width="172mm" height="105.44mm"/)
  assert.match(svg,/x="7.8" y="5" width="76.2" height="45.72"/)
  assert.match(svg,/font-size="3.175"/)
  assert.equal(svg.match(/<image /g).length,4)
  assert.throws(()=>plateSVG(result,['https://example.org']))
  assert.throws(()=>plateSVG(result,panels.map(()=>'data:image/png;base64," onload="bad')))
})
test('Exhaustive reference scan agrees at every checked tenth, including impossible grids',t=>{
  let count=0
  for(const px of [180,480,899,900,1200,2200])
    for(const type of [0,6,9,11])
      for(const ratio of [.4,1,1.5])
        for(const gap of [0,3.5,8])
          for(const height of [72,210]){
            const {panels,settings}=sample()
            const cells=panels.map(p=>({...p,w:px,h:Math.round(px*ratio),type}))
            const result=solve(cells,{...settings,gap,height})
            for(const candidate of result.choices) {
              let found=0
              for(let n=1;n<=candidate.sheet*10;n++){
                const width=n/10
                if (width*candidate.cols+(candidate.cols-1)*gap>candidate.sheet+1e-8) break
                // 899 x 360 px is not exactly 1:0.4. Use the integer raster dimensions.
                if ((5+width*cells[0].h/px)*candidate.rows+(candidate.rows-1)*gap>height+1e-8) break
                if (px*25.4/width<300-1e-8) break
                if(!type || type*width/72>=7-1e-8) found=width
              }
              assert.equal(candidate.status==='pass'?candidate.width:0,found)
              count++
            }
          }
  assert.equal(count,3456)
  t.diagnostic(count+' complete grid searches')
})

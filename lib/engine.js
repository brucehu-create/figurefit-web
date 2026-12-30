// Physical sizes in millimetres. One typographic point is 1/72 inch.
// Widths are chosen in tenths of a millimetre. Compare unrounded quantities.
export const MM = 25.4
export const LETTER_BAND = 5
export const LETTER_PT = 9
export const MAX_PANELS = 4
export const TARGETS = Object.freeze([84, 172])
export const DEFAULTS = Object.freeze({ sheet: 84, height: 210, gap: 4, minPt: 7, minPpi: 300, cols: 2, mode: 'fill' })
export const LIMITS = Object.freeze({
  sheet: [25, 450], height: [20, 900], gap: [0, 12], minPt: [3, 9], minPpi: [72, 2400],
  ref: [5, 500], type: [0, 150], w: [1, 64000], h: [1, 64000], cols: [1, MAX_PANELS]
})
export const tag = i => 'ABCD'[i]
const EPS = 1e-8
const floorTenth = value => Math.floor(value * 10 + EPS) / 10
const ceilTenth = value => Math.ceil(value * 10 - EPS) / 10
export const exact = value => value == null ? null : Math.round(value * 1e6) / 1e6
const finiteWithin = (key, value) => Number.isFinite(value) && value >= LIMITS[key][0] && value <= LIMITS[key][1]
const owns = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key)
function numeric(key, value, integer = false) {
  if (!finiteWithin(key, value) || (integer && !Number.isInteger(value))) throw new RangeError('Invalid numeric field: ' + key)
  return value
}
export function validatePanel(panel) {
  if (!panel || Array.isArray(panel) || !owns(panel, 'type')) throw new TypeError('Missing panel or text status')
  // Construct a new object. No filename, image bytes, caption, DOM or file metadata can escape.
  return { w: numeric('w', panel.w, true), h: numeric('h', panel.h, true),
    ref: numeric('ref', panel.ref), type: panel.type === null ? null : numeric('type', panel.type) }
}
export function normalize(panels, settings) {
  if (!Array.isArray(panels) || panels.length < 1 || panels.length > MAX_PANELS) throw new RangeError('Use 1 to 4 panels')
  const sizes = panels.map(validatePanel)
  const controls = {}
  for (const k of ['sheet','height','gap','minPt','minPpi','cols']) controls[k] = numeric(k, settings[k], k === 'cols')
  if (controls.cols > sizes.length || controls.sheet - (controls.cols - 1) * controls.gap < 0.1 * controls.cols - EPS) {
    throw new RangeError('Grid does not fit the available width')
  }
  if (!['fill','fit'].includes(settings.mode)) throw new RangeError('Unknown width policy')
  controls.mode = settings.mode
  return { panels: sizes, settings: controls }
}
export function sample() {
  return {panels: Array.from({ length: 4 }, () => ({ w: 900, h: 540, ref: 72, type: 9 })), settings: {...DEFAULTS}}
}
export function bounds(panels, settings) {
  const per = panels.map((p,i) => ({ id:tag(i), lower:p.type > 0 ? p.ref * settings.minPt / p.type : 0,
    upper:p.w * MM / settings.minPpi, unknown:p.type === null }))
  const lower = Math.max(...per.map(p => p.lower))
  const upper = Math.min(...per.map(p => p.upper))
  return { lower, upper, lo:Math.max(0.1, ceilTenth(lower)), hi:floorTenth(upper), unknown:per.some(p => p.unknown),
    textIds:per.filter(p => lower > 0 && p.lower === lower).map(p=>p.id),
    rasterIds:per.filter(p => p.upper === upper).map(p=>p.id), per }
}
// Each row is only as tall as its tallest image. Panels are never cropped or stretched.
function rowsFor(panels, cols) {
  const rows = []
  for(let start=0; start<panels.length; start+=cols) {
    rows.push(Math.max(...panels.slice(start,start+cols).map(p => p.h / p.w)))
  }
  return rows
}
export function evaluate(panels, settings) {
  const {sheet, height, gap, minPt, minPpi, cols, mode} = settings
  const limits = bounds(panels, settings)
  const ratios = rowsFor(panels, cols)
  const rows = ratios.length
  const fixed = rows * LETTER_BAND + (rows - 1) * gap
  const ratioSum = ratios.reduce((a,b)=>a+b,0)
  const fill = floorTenth((sheet - (cols - 1) * gap) / cols)
  const byHeight = floorTenth((height - fixed) / ratioSum)
  const largest = Math.min(byHeight, limits.hi, fill)
  const width = mode === 'fit' && largest >= 0.1 ? largest : fill
  if (width < 0.1) return null
  const usedWidth = width * cols + (cols - 1) * gap
  const usedHeight = width * ratioSum + fixed
  const left = (sheet - usedWidth)/2
  let rowTop = 0
  const cells = []
  for (const [i,p] of panels.entries()) {
    const row = Math.floor(i/cols), col = i % cols
    if (i && col === 0) rowTop += ratios[row-1] * width + LETTER_BAND + gap
    const ppi = p.w * MM / width
    const pt = p.type > 0 ? p.type * width / p.ref : null
    const y = rowTop + LETTER_BAND
    cells.push({ id:tag(i), x:left+col*(width+gap), y, width, height:width*p.h/p.w,
      ppi, pt, textUnknown:p.type===null, lowText:pt!==null && pt+EPS<minPt, lowPpi:ppi+EPS<minPpi })
  }
  const failures = []
  if (cells.some(cell => cell.lowText)) failures.push('type')
  if (cells.some(cell => cell.lowPpi)) failures.push('density')
  if (usedHeight > height + EPS) failures.push('height')
  const status = failures.length ? 'fail' : limits.unknown ? 'unknown' : 'pass'
  const smallest = Math.min(...cells.map(cell=>cell.pt ?? Infinity))
  return {sheet, cols, rows, width, usedHeight, usedWidth, left, cells, fill, byHeight, largest, status, failures,
    knownPt:Number.isFinite(smallest)?smallest:null, ppi:Math.min(...cells.map(cell=>cell.ppi)), missing:limits.unknown,
    fitsRange:largest>=limits.lo, limit: Math.min(fill,byHeight,limits.hi) }
}
const rankPlans = (a,b) => b.width-a.width || a.sheet-b.sheet || a.usedHeight-b.usedHeight || a.cols-b.cols
export function solve(panels, settings) {
  const safe = normalize(panels, settings)
  const limits = bounds(safe.panels, safe.settings)
  const current = evaluate(safe.panels, safe.settings)
  const choices = []
  for (const sheet of new Set([...TARGETS, safe.settings.sheet])) {
    for(let cols=1; cols<=safe.panels.length; cols++) {
      const candidate = evaluate(safe.panels,{...safe.settings,sheet,cols,mode:'fit'})
      if(candidate) choices.push(candidate)
    }
  }
  const valid = choices.filter(plan=>plan.status==='pass').sort(rankPlans)
  const best = valid[0] ?? null
  return {...safe,limits,current,choices,best}
}
export function applyPlan(settings, plan) {
  return {...settings,sheet:plan.sheet,cols:plan.cols,mode:'fit'}
}
export function minimumSourcePixels(width, minPpi) {
  return Math.ceil(width * minPpi / MM - EPS)
}
export function minimumSourceType(width, ref, minPt) {
  return ceilTenth(minPt*ref/width)
}

// Measurements returned by the chat are a deliberately small projection of a solved layout.
export function summary(plan) {
  if (!plan) return null
  return { widthMm:plan.sheet, columns:plan.cols, rows:plan.rows, panelMm:plan.width, plateHeightMm:exact(plan.usedHeight),
    insetEachSideMm:exact(plan.left), smallestKnownPt:exact(plan.knownPt), lowestPpi:exact(plan.ppi),
    unknownText:plan.missing, status:plan.status, failures:[...plan.failures] }
}
export function inspection(result) {
  const {current, panels, limits, settings} = result
  return {
    ok:true, settings:{maxHeightMm:settings.height, gutterMm:settings.gap, minimumPt:settings.minPt, targetPpi:settings.minPpi,
      panelLetterPt:LETTER_PT, letterBandMm:LETTER_BAND},
    embeddedTypeRule:'null = not checked, 0 = no embedded text. Panel letters are separate.',
    panels:panels.map((p,i)=>({id:tag(i),pixels:[p.w,p.h],referenceMm:p.ref,sourcePt:p.type,placedPt:exact(current.cells[i].pt),
      effectivePpi:exact(current.cells[i].ppi),needsAtLeastPixels:minimumSourcePixels(current.width,settings.minPpi),
      sourcePtForCurrentWidth:p.type>0 ? minimumSourceType(current.width,p.ref,settings.minPt) : null})),
    panelBandMm:[limits.lo,limits.hi], bandPossible:limits.lo<=limits.hi,
    textLimitedBy:limits.textIds, densityLimitedBy:limits.rasterIds, current:summary(current)
  }
}
export function comparisons(result) {
  return {ok:true, policy:'Best checked width, then narrower sheet, then shorter grid. A suggestion only.',
    exampleWidthsMm:[...TARGETS], alternatives:result.choices.map(summary), suggested:summary(result.best)}
}
export function layoutReport(result) {
  return {format:'figurefit/1', presentationOnly:true, ...inspection(result), ...comparisons(result),
    source:normalize(result.panels, result.settings),
    placementsMm:result.current.cells.map(cell=>({panel:cell.id,x:exact(cell.x),y:exact(cell.y),
      width:exact(cell.width),height:exact(cell.height)})),
    limitations:'No OCR. Nominal point sizes supplied by the user. This check does not test research findings or certify publication.'}
}
export function exampleProof() {
  const {panels,settings}=sample()
  const result=solve(panels,settings)
  return {ok:true, kind:'Public synthetic example. Never the visitor’s sheet.', ...inspection(result), ...comparisons(result),
    formulas:{ppi:'pixels × 25.4 / placed mm',pt:'source pt × placed mm / reference mm',
      interval:'lower = minimum pt × reference mm / source pt. Upper = pixels × 25.4 / target ppi.'} }
}
// The bridge accepts scalars only. It has no dependency on storage, a page, or an image decoder.
export const PUBLIC_KEYS = Object.freeze(['pixels','placedMm','referenceMm','sourcePt','minimumPt','targetPpi'])
export function calculateFit(args) {
  if (!args || typeof args!=='object' || Array.isArray(args) || Object.keys(args).length!==PUBLIC_KEYS.length ||
    !PUBLIC_KEYS.every(key=>owns(args,key) && Number.isFinite(args[key]))) {
    return {ok:false,reason:'Supply exactly the six numeric inputs, without names, files or URLs.'}
  }
  try {
    const {pixels,placedMm,referenceMm,sourcePt,minimumPt,targetPpi}=args
    numeric('w',pixels,true)
    numeric('ref',referenceMm)
    numeric('type',sourcePt)
    numeric('minPt',minimumPt)
    numeric('minPpi',targetPpi)
    if(placedMm<0.1 || placedMm>450) throw new RangeError('Invalid numeric field: placedMm')
    const lo=sourcePt>0?ceilTenth(minimumPt*referenceMm/sourcePt):0.1
    const hi=floorTenth(pixels*MM/targetPpi)
    const placedPt=sourcePt>0?sourcePt*placedMm/referenceMm:null
    const ppi=pixels*MM/placedMm
    return {ok:true, kind:'Scalar calculation only', placedPt:exact(placedPt), effectivePpi:exact(ppi),
      textFits:placedPt===null?null:placedPt+EPS>=minimumPt, densityFits:ppi+EPS>=targetPpi,
      widthBandMmAtOneDecimal:[Math.max(0.1,lo),hi], bandPossible:Math.max(0.1,lo)<=hi,
      requiredPixels:minimumSourcePixels(placedMm,targetPpi)}
  } catch(error) {
    return {ok:false,reason:error.message}
  }
}

// An agent gets the checked result directly. It never has to choose from failed candidates.
export function printDecision(result) {
  const plans=result.choices
  const possible=plans.filter(p=>p.status==='pass').sort(rankPlans)
  const selected=summary(possible[0])
  const tally={tested:plans.length,passed:possible.length}
  if(!selected) {
    const unverified=result.limits.unknown
    return {ok:true,suggested:null,...tally,verified:unverified?'No verified layout. Check the missing type sizes.':'No layout in this selection meets all limits.',
      problems:[...new Set(plans.flatMap(p=>p.failures))],unknownText:unverified}
  }
  const type=selected.smallestKnownPt==null?'No embedded text':selected.smallestKnownPt+' pt'
  const statement='Sheet width: '+selected.widthMm+' mm. Layout: '+selected.columns+' columns × '+selected.rows+
    ' rows. Panel width: '+selected.panelMm+' mm. Resolution: '+selected.lowestPpi+' ppi. Type size: '+
    type+'. Margin on each side: '+selected.insetEachSideMm+' mm.'
  return {ok:true,verified:statement,suggested:selected,...tally}
}
export function printReading(result) {
  const details=inspection(result)
  const {current,settings,limits}=result
  const type=current.knownPt==null?'':exact(current.knownPt)+' pt (minimum '+settings.minPt+' pt). '
  const values=type+exact(current.ppi)+' ppi (minimum '+settings.minPpi+' ppi).'
  const rule=current.status==='pass'?'Meets all stated limits.':current.status==='unknown'?'Check the missing type.':'Confirmed failure: '+current.failures.join(', ')+'.'
  const decision=printDecision(result)
  return {verified:rule+' '+values+(limits.unknown?' Some type sizes are missing.':''),
    bestVerifiedLayout:decision.verified, ...details}
}

import {sample, solve, tag, exact, applyPlan, exampleProof, LETTER_BAND, LETTER_PT, MM, minimumSourcePixels} from './lib/engine.js'
import {App} from './script.js'
import {drawStudy} from './lib/study.js'
import {decodeFiles,download} from './lib/io.js'

const el = id => document.getElementById(id)
const all = selector => Array.from(document.querySelectorAll(selector))
const bind = (id, run) => el(id).addEventListener('click',run)
const translated = all('[data-zh]').map(node=>[node,node.textContent,node.dataset.zh])
let zh = new URL(location.href).searchParams.get('lang')==='zh'
const say = (en,cn) => zh ? cn : en
const fmt = (num,decimals=2)=>num==null?'–':String(Number(num.toFixed(decimals)))
const numUnit = (num,unit) => fmt(num)+' '+unit
const names = {type:['Small type','字号偏小'],density:['Low resolution','分辨率不足'],height:['Too tall','高度超限']}
let localData = sample()
let result = solve(localData.panels,localData.settings)
let exampleSources, sources=[], isExample=true, busy=false
let history=[]
function node(name,text,cls) {
  const output=document.createElement(name)
  if(text!==null && text!==undefined) output.textContent=text
  if(cls) output.className=cls
  return output
}
function setText(id,text) {el(id).textContent=text}
function showMessage(text=''){
  setText('message',text)
  el('message').hidden=!text
}
function localize() {
  document.documentElement.lang=zh?'zh-CN':'en'
  document.title=say('FigureFit — Print layout','FigureFit — 印刷版面检查')
  for (const [target,en,cn] of translated) target.textContent=say(en,cn)
  setText('lang',say('中文','English'))
  el('expand').setAttribute('aria-label',say('Enlarge preview','放大预览'))
  el('widths').setAttribute('aria-label',say('Sheet width in mm','版宽（毫米）'))
  el('colset').setAttribute('aria-label',say('Columns','列数'))
  el('plate').setAttribute('aria-label',say('Print preview','印刷版面预览'))
  all('button.close[aria-label]').forEach(btn=>btn.setAttribute('aria-label',say('Close','关闭')))
  const pub=exampleProof()
  setText('publicValues',say('Example','示例')+' · '+pub.current.panelMm+' mm → '+pub.suggested.panelMm+' mm · '+pub.suggested.lowestPpi+' ppi')
  window.dispatchEvent(new Event('figurefit-language'))
}
function commit(panels,settings,remember=true) {
  const after=solve(panels,settings)
  if(remember) {
    history.push(structuredClone(localData))
    if(history.length>24) history.shift()
  }
  localData={panels:after.panels,settings:after.settings}
  result=after
  App.publish(after.panels,after.settings)
  showMessage()
  render()
}
function updateGrid(changes) {
  if(busy) return
  try {commit(localData.panels,{...localData.settings,...changes})}
  catch {showMessage(say('There is no room for this many columns. Reduce the gutter or choose a wider sheet.','所选版宽容不下这么多列，请减小图间距或增加版宽。'))}
}
function selectPlan(plan) {
  if(!plan || busy) return
  const start=el('work').getBoundingClientRect().top
  updateGrid(applyPlan(localData.settings,plan))
  if(start< -100) el('work').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
}
function reset() {
  if(busy) return
  const initial=sample()
  isExample=true
  if(!exampleSources) exampleSources=initial.panels.map((_,i)=>drawStudy(i))
  sources=exampleSources
  history=[]
  commit(initial.panels,initial.settings,false)
}
function describe(plan){
  if(plan.status==='pass') return say('Fits','符合')
  if(plan.status==='unknown') return say('Check type','字号待核实')
  return plan.failures.map(key=>say(...names[key])).join(' · ')
}
function plate(container,interactive) {
  const {sheet,usedHeight,cells}=result.current
  container.replaceChildren()
  for(const [i,cell] of cells.entries()){
    const frame=node(interactive?'button':'div',null,'panel')
    const img=node('img')
    img.src=sources[i]
    img.alt=''
    const label=node('b',cell.id)
    frame.style.left=(cell.x/sheet*100)+'%'
    frame.style.top=(cell.y/usedHeight*100)+'%'
    frame.style.width=(cell.width/sheet*100)+'%'
    frame.style.height=(cell.height/usedHeight*100)+'%'
    label.style.top=((-LETTER_BAND+.45)/cell.height*100)+'%'
    frame.append(label,img)
    if(interactive) {
      frame.type='button'
      frame.setAttribute('aria-label',say('Edit panel ','修改图 ')+cell.id)
      frame.title=cell.id+' · '+numUnit(cell.width,'mm')+' · '+numUnit(cell.ppi,'ppi')+(cell.pt!=null?' · '+numUnit(cell.pt,'pt'):'')
      frame.onclick=()=>openSpec(i)
    }
    container.append(frame)
  }
}
function scaleLabels(container,scale) {
  for(const label of container.querySelectorAll('.panel b')) label.style.fontSize=(LETTER_PT*MM/72*scale)+'px'
}
function resize() {
  const {sheet,usedHeight}=result.current
  const viewport=el('viewport'), board=el('board')
  const scale=Math.min(viewport.clientWidth/sheet,viewport.clientHeight/usedHeight)
  if(scale<=0)return
  board.style.width=(sheet*scale)+'px'
  board.style.height=(usedHeight*scale)+'px'
  scaleLabels(el('plate'),scale)
  if(el('large').open) {
    const big=el('largePaper')
    big.style.aspectRatio=sheet+' / '+usedHeight
    big.style.width='min(100%, '+(innerHeight*1.75*sheet/usedHeight)+'px)'
    scaleLabels(big,big.getBoundingClientRect().width/sheet)
  }
}
function renderDraft() {
  const {current:plan,panels,settings}=result
  const isCustom=![84,172].includes(plan.sheet)
  setText('project',isExample?say('Coastal relief','海岸地形图'):say('Local figure','本地图件'))
  const count=say(panels.length+' panel'+(panels.length>1?'s':''),panels.length+' 幅图')
  const source=isExample?say('Example','示例'):say('Local files','本地图片')
  setText('sourceCaption',[source,count,settings.gap+say(' mm gutters',' 毫米图间距')].join('  ·  '))
  all('[data-sheet]').forEach(btn=>btn.setAttribute('aria-pressed',Number(btn.dataset.sheet)===plan.sheet))
  all('[data-col]').forEach(btn=>{
    btn.setAttribute('aria-pressed',Number(btn.dataset.col)===plan.cols)
    btn.disabled=Number(btn.dataset.col)>panels.length
  })
  setText('custom',isCustom?numUnit(plan.sheet,'mm'):say('Custom','自定'))
  el('custom').setAttribute('aria-pressed',isCustom)
  for(const mode of ['fit','fill']) el(mode).setAttribute('aria-pressed',mode===settings.mode)
  setText('zoomStatus',say('Scaled preview','缩放预览')+'  ·  '+plan.cols+' × '+plan.rows)
  setText('measure',numUnit(plan.sheet,'mm'))
  setText('baseMeasure',numUnit(plan.width,'mm')+say(' per panel',' / 幅')+(plan.left>.05?'  ·  '+numUnit(plan.left,'mm')+say(' inset',' 边距'):''))
  el('undo').hidden=history.length===0
  plate(el('plate'),true)
  resize()
}
function metric(name,value,goal,bad) {
  const row=node('div')
  row.append(node('dt',name),node('dd',value,bad?'alert':''),node('dd',goal,'goal'))
  el('metrics').append(row)
}
function renderBand() {
  const {limits,current}=result
  const impossible=limits.hi<limits.lo
  const maximum=Math.max(.1,current.width,limits.hi,limits.lo)*1.15
  const minimum=limits.lower>0 ? limits.lo : 0
  const span=impossible ? say('No overlap','无交集') : (minimum ? fmt(minimum)+'–':'≤ ')+numUnit(limits.hi,'mm')
  setText('interval',span)
  el('safe').style.left=(100*minimum/maximum)+'%'
  el('safe').style.width=(100*Math.max(0,limits.hi-minimum)/maximum)+'%'
  el('safe').style.minWidth=impossible?'0':'3px'
  el('pointer').style.left=(100*current.width/maximum)+'%'
  setText('pointerLabel',say('Now ','当前 ')+numUnit(current.width,'mm'))
  setText('whyRange',limits.unknown?say('Type incomplete','字号未核实'):say('Before height limit','未计版面高度'))
}
function renderChecks(){
  const {current:p,limits,settings:r,best}=result
  const problem=p.failures[0], pass=p.status==='pass', missing=limits.unknown
  const conflict=limits.hi<limits.lo
  const bad=p.cells.filter(cell=>cell.lowPpi).map(cell=>cell.id)
  const affected=bad.length===1?'Panel '+bad[0]+' falls':bad.length===p.cells.length?'All panels fall':'Panels '+bad.join(', ')+' fall'
  const titles={
    type:say('Labels are too small','图内字号偏小'),
    density:say('Resolution is too low','印刷分辨率不足'),
    height:say('The grid is too tall','组图超出版面高度'),
    pass:say('This layout fits','当前排版符合要求'),
    unknown:say('Check the source type','请核对原稿字号')}
  const title=conflict?say('No common width','图宽要求相互冲突'):titles[problem||p.status]
  const explanations={
    type:say('At '+p.width+' mm, the smallest label prints at '+fmt(p.knownPt)+' pt. The minimum is '+r.minPt+' pt.',
      '每幅图宽 '+p.width+' 毫米时，最小字号为 '+fmt(p.knownPt)+' 磅，低于设定的 '+r.minPt+' 磅。'),
    density:say(affected+' below '+r.minPpi+' ppi at this width.','当前图宽下，图 '+bad.join('、')+' 的分辨率低于 '+r.minPpi+' ppi。'),
    height:say('The panel rows and letter bands need '+fmt(p.usedHeight)+' mm of the available '+r.height+' mm.','图件和字母标注共需 '+fmt(p.usedHeight)+' 毫米，版面可用高度为 '+r.height+' 毫米。'),
    pass:say('The stated type, image resolution and total height meet your limits.','按已填写的原稿参数，字号、分辨率和组图高度均符合设定标准。'),
    unknown:say('The pixel count is known. Mark the embedded type for each panel before relying on this check.','像素尺寸已读取。还需要逐幅确认原图中是否有文字及原始字号。')
  }
  const why=conflict?say('Type needs '+limits.lo+' mm or more. Resolution allows at most '+limits.hi+' mm.','字号要求图宽至少 '+limits.lo+' 毫米，分辨率要求图宽最多 '+limits.hi+' 毫米。'):explanations[problem||p.status]
  el('results').dataset.state=p.status
  setText('stateText',pass?say('Checked','检查通过'):p.status==='unknown'?say('Incomplete','信息不全'):say('Needs attention','需要调整'))
  setText('verdict',title)
  setText('explain',why)
  el('metrics').replaceChildren()
  metric(say('Smallest label','最小字号'),missing?say('Unknown','待核实'):p.knownPt===null?say('None','无内嵌文字'):numUnit(p.knownPt,'pt'),'≥ '+r.minPt+' pt',p.failures.includes('type'))
  metric(say('Resolution','有效分辨率'),numUnit(p.ppi,'ppi'),'≥ '+r.minPpi+' ppi',p.failures.includes('density'))
  metric(say('Total height','总高度'),numUnit(p.usedHeight,'mm'),'≤ '+r.height+' mm',p.failures.includes('height'))
  renderBand()
  el('apply').hidden=pass
  el('exports').hidden=!pass
  if(pass) {
    setText('advice',say('The SVG includes your images at their calculated size. The report contains numbers only.','SVG 内嵌原图并保留排版尺寸，检查记录只含尺寸和检查结果。'))
  } else if (missing) {
    const unverified=p.cells.filter(cell=>cell.textUnknown).map(cell=>cell.id).join(', ')
    setText('advice',say('Missing type information for '+unverified+'. If a panel has no lettering, choose “No text”.','图 '+unverified+' 尚未核实字号。图内没有文字时，请选择“无文字”。'))
    setText('apply',say('Check panel settings','填写原稿字号'))
  } else if(best){
    setText('advice',say('Try '+best.cols+' × '+best.rows+' on a '+best.sheet+' mm sheet. Each panel is '+best.width+' mm wide'+(best.knownPt===null?'.':', with '+fmt(best.knownPt)+' pt labels.'),
      '建议版宽 '+best.sheet+' 毫米，按 '+best.cols+' 列 '+best.rows+' 行排版。每幅图宽 '+best.width+' 毫米'+(best.knownPt===null?'。':'，最小字号为 '+fmt(best.knownPt)+' 磅。')))
    setText('apply',say('Use suggested layout','采用建议方案'))
  } else {
    const required=minimumSourcePixels(limits.lo,r.minPpi)
    setText('advice',conflict?say('To keep the lettering, export at least '+required+' pixels across from the source for '+limits.rasterIds.join(', ')+'. Avoid enlarging a small bitmap.','如要保持字号，请从原稿重新导出图 '+limits.rasterIds.join('、')+'，像素宽度至少为 '+required+'。直接放大位图不能恢复细节。'):say('No checked grid fits this space. Check the sheet size and gutters, or revise the original artwork.','当前没有符合条件的排法。请核对版宽与间距，或调整原稿。'))
    setText('apply',say('Review measurements','核对参数'))
  }
}
function renderRows(){
  const table=node('table'), head=node('thead'), tr=node('tr')
  const heads=[say('Layout','版式'),say('Panel','图宽'),say('Type','字号'),say('Resolution','分辨率'),say('Height','高度'),say('Check','检查结果')]
  for(const title of heads) {const th=node('th',title);th.scope='col';tr.append(th)}
  head.append(tr)
  const body=node('tbody')
  const {current,choices,best}=result
  for(const plan of choices) {
    const row=node('tr')
    row.dataset.state=plan.status
    const chosen=plan.sheet===current.sheet && plan.cols===current.cols && Math.abs(plan.width-current.width)<1e-8
    row.classList.toggle('selected',chosen)
    const name=plan.sheet+' mm · '+plan.cols+' × '+plan.rows
    const first=node('td'),button=node('button',name)
    button.type='button';button.setAttribute('aria-pressed',chosen)
    first.append(button)
    if(chosen||plan===best) first.append(node('small',chosen?say('Current','当前'):say('Suggested','建议')))
    row.append(first)
    const values=[numUnit(plan.width,'mm'),plan.missing?'?':plan.knownPt==null?'–':numUnit(plan.knownPt,'pt'),numUnit(plan.ppi,'ppi'),numUnit(plan.usedHeight,'mm')]
    values.forEach((value,i)=>{const td=node('td',value);td.dataset.label=heads[i+1];row.append(td)})
    const check=node('td',describe(plan))
    check.prepend(node('span',null,'sign'))
    row.append(check)
    row.addEventListener('click',()=>selectPlan(plan))
    body.append(row)
  }
  table.append(head,body)
  el('layoutRows').replaceChildren(table)
}
function showEvidence() {
  const current=result.current,best=result.best
  const desc = p=>p.sheet+' mm · '+p.cols+' × '+p.rows+' · '+numUnit(p.width,'mm')+say(' per panel',' / 幅')+
     ' · '+(p.missing?say('Type unverified','字号待核实'):p.knownPt==null?say('No embedded type','无图内文字'):numUnit(p.knownPt,'pt'))+' · '+numUnit(p.ppi,'ppi')
  setText('liveNow',say('Current: ','当前排版　')+desc(current)+' · '+describe(current))
  setText('liveSuggestion',best?say('Suggested: ','建议排版　')+desc(best):say('No verified alternative.','暂无符合全部条件的排法。'))
}
function render() {renderDraft();renderChecks();renderRows();showEvidence()}
function openSettings(focus='sheet') {
  if(busy)return
  for (const name of ['sheet','height','gap','minPt','minPpi']) el(name).value=localData.settings[name]
  el('gridProblem').hidden=true
  el('settings').showModal()
  el(focus).focus()
}
el('editGrid').onsubmit=event=>{
  event.preventDefault()
  const settings={...localData.settings}
  for (const name of ['sheet','height','gap','minPt','minPpi'])settings[name]=el(name).valueAsNumber
  try{commit(localData.panels,settings);el('settings').close()}
  catch {
    el('gridProblem').hidden=false
    setText('gridProblem',say('The gutters use all of the selected width. Choose a smaller gutter.','图间距占用了全部版宽，请减小间距。'))
  }
}
function field(name,control) {
  const label=node('label',name)
  label.append(control)
  return label
}
function numberInput(id,initial,min,max) {
  const input=node('input')
  Object.assign(input,{id,type:'number',value:initial,min,max,step:'0.1',required:true})
  return input
}
function openSpec(target=0) {
  if(busy)return
  const rows=el('specRows')
  rows.replaceChildren()
  for(const [i,panel] of localData.panels.entries()) {
    const row=node('div',null,'panelRow'), label=node('div',null,'specTitle')
    label.append(node('b',tag(i)),node('span',panel.w+' × '+panel.h+' px'))
    const kind=node('select')
    kind.id='kind'+i
    for(const [value,title] of [['unknown',say('Unknown','待核实')],['typed',say('Has text','有文字')],['none',say('No text','无文字')]]) kind.add(new Option(title,value))
    kind.value=panel.type===null?'unknown':panel.type===0?'none':'typed'
    const ref=numberInput('ref'+i,panel.ref,5,500)
    const type=numberInput('type'+i,panel.type||'',.1,150)
    const sync=()=>{
      ref.disabled=type.disabled=isExample||kind.value!=='typed'
    }
    if(!isExample && !panel.type)ref.value=''
    kind.disabled=isExample
    kind.onchange=sync;sync()
    row.append(label,field(say('Embedded type','图内文字'),kind),field(say('Width (mm)','原宽（毫米）'),ref),field(say('Size (pt)','字号（磅）'),type))
    rows.append(row)
  }
  el('sampleNote').hidden=!isExample
  setText('checkPanels',isExample?say('Done','完成'):say('Check panels','检查图件'))
  el('editor').showModal()
  if(!isExample)el('kind'+target).focus()
}
el('editPanels').onsubmit=event=>{
  event.preventDefault()
  if(isExample){el('editor').close();return}
  const panels=localData.panels.map((p,i)=>{
    const kind=el('kind'+i).value
    return {...p,ref:kind==='typed'?el('ref'+i).valueAsNumber:p.ref,
      type:kind==='typed'?el('type'+i).valueAsNumber:kind==='none'?0:null}
  })
  commit(panels,localData.settings)
  el('editor').close()
}
async function openFiles(list) {
  if(!list.length||busy) return
  const files=[...list]
  const errors={
    count:say('Open up to four panels at a time.','每次最多打开四张图。'),
    bytes:say('One file is larger than 20 MB.','单张图不能大于 20 MB。'),
    pixels:say('Use at most 12 MP per panel, 24 MP total and 16,000 pixels per side.','单张图最多 1200 万像素，合计最多 2400 万像素，单边不超过 16000 像素。'),
    aspect:say('Use a panel with an aspect ratio between 1:40 and 40:1.','请使用宽高比在 1:40 至 40:1 之间的图片。'),
    format:say('Use PNG or JPEG files. The current sheet was kept.','请使用 PNG 或 JPEG 图片。原排版已保留。'),
    decode:say('Could not decode this image. Your previous layout is unchanged.','这张图片无法读取，原排版已保留。')
  }
  busy=true
  el('pick').disabled=true
  App.invalidate()
  showMessage(say('Reading images locally…','正在本地读取图片…'))
  try {
    const decoded=await decodeFiles(files)
    const next={...localData.settings,cols:Math.min(localData.settings.cols,decoded.panels.length),mode:'fill'}
    const input=solve(decoded.panels,next)
    sources=decoded.sources
    isExample=false
    history=[]
    commit(input.panels,input.settings,false)
  } catch(e){
    App.publish(localData.panels,localData.settings)
    showMessage(errors[e.message]||errors.decode)
    return
  } finally {
    busy=false
    el('pick').disabled=false
    el('files').value=''
  }
  openSpec()
}
bind('pick',()=>el('files').click())
el('files').addEventListener('change',event=>openFiles(event.target.files))
for(const ev of ['dragenter','dragover']) document.addEventListener(ev,event=>{
  if(!event.dataTransfer.types.includes('Files')) return
  event.preventDefault()
  if(!document.querySelector('dialog[open]'))el('drop').hidden=false
})
document.addEventListener('dragleave',ev=>{if(!ev.relatedTarget)el('drop').hidden=true})
document.addEventListener('drop',event=>{
  event.preventDefault()
  el('drop').hidden=true
  if(!document.querySelector('dialog[open]'))openFiles(event.dataTransfer.files)
})
bind('lang',()=>{zh=!zh;localize();render()})
bind('reset',reset)
bind('options',()=>openSettings('minPt'))
bind('custom',()=>openSettings())
bind('sources',()=>openSpec())
bind('how',()=>el('guide').showModal())
bind('apply',()=>{
  if(result.limits.unknown) openSpec()
  else if(result.best) selectPlan(result.best)
  else if(result.limits.hi<result.limits.lo) openSpec()
  else openSettings()
})
bind('undo',()=>{
  if(!history.length||busy)return
  const previous=history.pop()
  commit(previous.panels,previous.settings,false)
})
bind('expand',()=>{
  plate(el('largePaper'),false)
  el('large').showModal()
  resize()
})
el('large').addEventListener('close',()=>el('largePaper').replaceChildren())
for(const id of ['json','saveReport','svg'])bind(id,()=>{if(!busy)download(result,sources,id==='svg'?'svg':'json')})
all('.close').forEach(button=>button.onclick=()=>button.closest('dialog').close())
all('[data-col]').forEach(btn=>btn.onclick=()=>updateGrid({cols:Number(btn.dataset.col)}))
all('[data-sheet]').forEach(btn=>btn.onclick=()=>updateGrid({sheet:Number(btn.dataset.sheet)}))
for(const mode of ['fill','fit'])bind(mode,()=>updateGrid({mode}))
localize()
reset()
new ResizeObserver(resize).observe(el('viewport'))
window.addEventListener('resize',resize)

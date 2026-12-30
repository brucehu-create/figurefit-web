import {App} from '../script.js'

// Do not turn language-model unit swaps into layout advice. Keep the original answer
// available, with an independent numerical receipt from the same tool invocation.
function matchMeasurement(number, decimals, allowed) {
  const tolerance=0.50001*Math.pow(10,-Math.min(6,decimals))
  return allowed.some(value=>Number.isFinite(value)&&Math.abs(value-number)<=tolerance)
}
export function validateUnits(words, reading, choice) {
  if(!reading?.ok)return {mismatch:false,count:0}
  const p=reading.current, best=choice?.suggested
  const numbers={
    ppi:[p.lowestPpi,reading.settings.targetPpi,best?.lowestPpi,...reading.panels.map(c=>c.effectivePpi)],
    pt:[p.smallestKnownPt,reading.settings.minimumPt,reading.settings.panelLetterPt,best?.smallestKnownPt,
      ...reading.panels.flatMap(c=>[c.placedPt,c.sourcePt,c.sourcePtForCurrentWidth])],
    mm:[p.widthMm,p.panelMm,p.insetEachSideMm,p.plateHeightMm,best?.widthMm,best?.panelMm,best?.insetEachSideMm,
      best?.plateHeightMm,reading.settings.maxHeightMm,reading.settings.gutterMm,reading.settings.letterBandMm,
      ...reading.panelBandMm,...reading.panels.map(c=>c.referenceMm)]
  }
  let count=0,mismatch=false
  for(const pair of words.matchAll(/(\d+(?:\.\d+)?)\s*(ppi\b|pts?\b|磅|mm\b|毫米)/gi)){
    const unit=pair[2].toLowerCase()
    const key=unit==='ppi'?'ppi':['pt','pts','磅'].includes(unit)?'pt':'mm'
    const places=(pair[1].split('.')[1]||'').length
    count++
    if(!matchMeasurement(Number(pair[1]),places,numbers[key]))mismatch=true
  }
  return {mismatch,count}
}
function renderReceipt(record) {
  const feed=document.getElementById('ns-msgs')
  if(!feed || !record?.reading?.ok)return
  const latest=feed.querySelector('.ns-msg.user:last-of-type')||[...feed.querySelectorAll('.ns-msg.user')].at(-1)
  if(!latest || latest.dataset.fitReceipt || !latest.isConnected)return
  const following=[...feed.children].slice([...feed.children].indexOf(latest)+1)
  const answer=following.find(n=>n.matches('.ns-msg.bot:not(.ns-turn-status):not(.ns-private-note)'))
  if(!answer)return
  latest.dataset.fitReceipt='true'
  const zh=document.documentElement.lang==='zh-CN'
  const say=(en,cn)=>zh?cn:en
  const measured=record.reading.current
  const plan=record.choice?.suggested
  const evidence=plan||measured
  const check=validateUnits(answer.innerText,record.reading,record.choice)
  const receipt=document.createElement('section')
  receipt.className='numeric-receipt'
  receipt.dataset.check=check.mismatch?'check-units':'reference'
  const title=document.createElement('strong')
  title.textContent=plan?say('Calculated layout','程序计算的建议版式'):
    say('Measurements at the time of the question','提问时的版面尺寸')
  const data=document.createElement('p')
  const size=evidence.unknownText?say('Unverified text','字号待核实'):evidence.smallestKnownPt==null?
    say('No embedded text','无图内文字'):evidence.smallestKnownPt+' pt'
  data.textContent=evidence.widthMm+' mm · '+evidence.columns+' × '+evidence.rows+' · '+evidence.panelMm+
    say(' mm per panel',' 毫米 / 幅')+' · '+size+' · '+evidence.lowestPpi+' ppi'
  const note=document.createElement('p')
  if(plan) note.textContent=say('Inset on each side: ','两侧各留 ')+plan.insetEachSideMm+say(' mm. The editor has not been changed.',' 毫米。原版面尚未调整。')
  else if(record.choice)note.textContent=say('No verified suggestion.','暂无已核实的可用方案。')
  else note.textContent=record.reading.verified
  receipt.append(title,data,note)
  answer.before(receipt)
  if(check.mismatch){
    const disclosure=document.createElement('details')
    const label=document.createElement('summary')
    label.textContent=say('A number or unit differs. Show original model response','模型回答中有数值或单位与计算结果不一致。展开原文')
    disclosure.append(label)
    receipt.append(disclosure)
    disclosure.append(answer)
  }
  feed.scrollTop=feed.scrollHeight
}
export function attachReceipts(engine) {
  let record=null
  engine.trace.addEventListener('event',({detail:event})=>{
    if(event.kind==='run' && event.phase==='start')record=null
    if(event.kind==='tool' && event.phase==='end' && event.status==='ok'){
      if(event.tool==='website_inspect_sheet')record={reading:App.inspect(),choice:record?.choice}
      if(event.tool==='website_compare_grids')record={reading:App.inspect(),choice:App.compare()}
    }
    if(event.kind==='run' && event.phase==='end' && event.status==='ok' && record){
      const snapshot=record
      record=null
      // The reference chat finishes its own rendering before the receipt is attached.
      requestAnimationFrame(()=>requestAnimationFrame(()=>renderReceipt(snapshot)))
    }
  })
}

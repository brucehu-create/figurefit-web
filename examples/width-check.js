// A standalone client for the public calculation bridge. No editor module or model is needed.
import {ActionBridgeClient} from '../runtime/action-transport.js'

// Integrators can point this constant at the trusted FigureFit deployment from another origin.
const bridgeURL=new URL('../bridge/action-bridge.html', import.meta.url).href
const byId=name=>document.getElementById(name)
const buttons=Array.from(document.querySelectorAll('[data-width]'))
const status=byId('status')

async function compare(button) {
  const placedMm=Number(button.dataset.width)
  const args={pixels:900,placedMm,referenceMm:72,sourcePt:9,minimumPt:7,targetPpi:300}
  const client=new ActionBridgeClient(bridgeURL,'FigureFit calculator example')
  const timer=setTimeout(()=>client.dispose(),20000)
  byId('reply').hidden=true
  buttons.forEach(item=>{ item.disabled=true; item.setAttribute('aria-pressed',String(item===button)) })
  status.textContent='Connecting to the public bridge…'
  try {
    await client.connect()
    const catalog=await client.request('catalog')
    const names=catalog.map(tool=>tool.name).sort()
    if(names.join(',')!=='calculate_fit,sample_proof' || catalog.some(tool=>tool.effect!=='read')){
      throw new Error('Unexpected public actions')
    }
    const response=await client.request('execute',{name:'calculate_fit',args,requestId:'example-1'})
    if(!response?.ok || !Number.isFinite(response.placedPt) || !Number.isFinite(response.effectivePpi)) {
      throw new Error('No valid measurements')
    }
    const values=[['type',response.placedPt+' pt',response.textFits],
                  ['density',Number(response.effectivePpi.toFixed(2))+' ppi',response.densityFits]]
    for(const [id,amount,passed] of values){
      byId(id).textContent=amount
      byId(id+'-state').textContent=passed?'Meets limit':'Below limit'
      byId(id+'-state').className=passed?'ok':'below'
    }
    byId('public-actions').textContent=names.join('  ·  ')
    byId('data').textContent=JSON.stringify({input:args,result:response},null,2)
    byId('reply').hidden=false
    status.textContent='At '+placedMm+' mm per panel'
  } catch {
    status.textContent='No verified result. Check that the bridge can load, then try again.'
    buttons.forEach(item=>item.setAttribute('aria-pressed','false'))
  } finally {
    clearTimeout(timer)
    client.dispose()
    buttons.forEach(item=>{item.disabled=false})
    button.focus({preventScroll:true})
  }
}
buttons.forEach(button=>button.addEventListener('click',()=>compare(button)))

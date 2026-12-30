import assert from 'node:assert/strict'
import test from 'node:test'
import {readFile} from 'node:fs/promises'
import {ActionRegistry} from '../runtime/actions.js'
import {AgentNetwork, validateNetwork} from '../runtime/kernel.js'
import {runAgent} from '../runtime/runner.js'
import {TraceBus} from '../runtime/trace.js'
import {ScriptedModel} from './scripted_model.mjs'
import {registerActions as registerLocal} from '../site-actions.js'
import {registerActions as registerShared} from '../bridge/bridge-actions.js'
import {App} from '../script.js'
import {sample} from '../lib/engine.js'

const read=async path=>readFile(new URL('../'+path,import.meta.url),'utf8')
const manifest=JSON.parse(await read('agent-manifest.json'))
const config=JSON.parse(await read('figurefit.network.json'))
const network=new AgentNetwork(config,'figurefit')
const scope={base:'http://localhost:8080',network:'figurefit'}
const registry=new ActionRegistry()
registerLocal({register:registry.register.bind(registry,scope)})
const front=network.findFrontMan()
function conversation(steps) {
  const llm=new ScriptedModel(steps)
  const ctx={network,manifest,actions:registry,baseOrigin:scope.base,displayOrigin:'localhost:8080',trace:new TraceBus(),
    isTop:true,frontMan:front,history:[],llm,confirmWebsiteActions:async()=>{throw new Error('No writes are allowed')}}
  return {llm,ctx}
}
test('Manifest, declaration and static discovery all describe the actual network',async()=>{
  const validation=validateNetwork(network)
  assert.equal(validation.errors.length,0)
  assert.equal(front,'proofreader')
  assert.deepEqual(JSON.parse(await read('.well-known/nsdeploy.json')),manifest.linking)
  assert.deepEqual(JSON.parse(await read('agent-mcp.json')),manifest.agent_mcp)
  assert.ok(!manifest.llm_router.mock && !config.demo_mode)
  assert.deepEqual(manifest.allowed_peers,[])
  assert.deepEqual(manifest.linking.imports,[])
  assert.deepEqual(JSON.parse(await read('links.json')).networks.figurefit,{})
  assert.deepEqual(registry.catalog(scope).map(x=>x.name).sort(),[...manifest.actions.agentTools].sort())
  for(const entry of registry.catalog(scope)) {
    assert.equal(entry.effect,'read')
    assert.equal(entry.availability,'local-only')
    assert.equal(entry.inputSchema.additionalProperties,false)
  }
  const html=await read('index.html')
  for(const kind of ['header','chat','agents','settings'])assert.ok(html.includes('data-ns-slot="'+kind+'"'))
  assert.doesNotMatch(html,/TODO|<Site name>/)
})
test('The proofreader receives only usable tools and a real numeric action receipt',async t=>{
  const {llm,ctx}=conversation([{tool:'website_inspect_sheet'},{text:'Read complete.'}])
  const reply=await runAgent(ctx,front,'Which label is below my minimum?',null,[])
  assert.equal(reply.text,'Read complete.')
  assert.ok(llm.toolNames(0).includes('website_inspect_sheet'))
  assert.ok(!llm.toolNames(0).includes('website_compare_grids'))
  const receipt=llm.toolResults(1)[0]
  assert.equal(receipt.status,'succeeded')
  assert.equal(receipt.result.current.smallestKnownPt,5)
  assert.deepEqual(receipt.result.current.failures,['type'])
  const call=llm.calls[0],size=call.messages[0].content.length+JSON.stringify(call.tools).length
  assert.ok(size<=16000)
  t.diagnostic(size+' prompt and tool characters')
})
test('A comparison delegates to the specialist and returns a real plan without applying it', async()=>{
  const prior=App.inspect()
  const {llm,ctx}=conversation([
    {tool:'layout_planner',arguments:{request:'Compare the current grids.'}},
    {tool:'website_compare_grids'},
    {text:'Comparison ready.'},
    {text:'The editor has not changed.'}
  ])
  const reply=await runAgent(ctx,front,'Compare the possible layouts.',null,[])
  assert.equal(llm.calls.length,4)
  assert.ok(llm.toolNames(0).includes('layout_planner'))
  assert.ok(llm.toolNames(1).includes('website_compare_grids'))
  assert.ok(!llm.toolNames(1).includes('website_inspect_sheet'))
  assert.equal(llm.toolResults(2)[0].result.suggested.panelMm,76.2)
  assert.equal(reply.text,'The editor has not changed.')
  assert.deepEqual(App.inspect(),prior)
})
test('Every bridge read is a pure public action. There is no path to a live sheet.',async()=>{
  const remote=new Map()
  registerShared({register(entry){remote.set(entry.name,entry)}})
  assert.deepEqual([...remote.keys()].sort(),['calculate_fit','sample_proof'])
  for (const entry of remote.values()){
    assert.equal(entry.availability,'bridge')
    assert.equal(entry.effect,'read')
    assert.deepEqual(entry.callerOrigins,['*'])
  }
  const readPublic=remote.get('sample_proof').execute
  const before=readPublic()
  const {panels,settings}=sample()
  const noisy={...panels[0],w:1345,file:'not-public.png',pixels:'private-data',exif:'owner@example.com'}
  try{
    App.publish([noisy],{...settings,cols:1,sheet:106})
    assert.deepEqual(App.inspect().panels[0].pixels,[1345,540])
    assert.doesNotMatch(JSON.stringify(App.inspect()),/not-public|private-data|owner@/)
    assert.deepEqual(before,readPublic())
    assert.equal(before.current.widthMm,84)
    assert.equal(App.inspect().current.widthMm,106)
    App.invalidate()
    assert.equal(App.inspect().ok,false)
    assert.equal(App.compare().ok,false)
    assert.deepEqual(before,readPublic())
  } finally {App.publish(panels,settings)}
  for(const path of ['bridge/bridge-actions.js','lib/public-actions.js','lib/engine.js']) {
    const src=await read(path)
    assert.doesNotMatch(src,/document\.|localStorage|sessionStorage|\bfetch\(|\.\/script\.js|\.\/workbench\.js|FileReader/)
  }
})

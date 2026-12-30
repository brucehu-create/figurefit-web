// Adapted from the agentify-website mounted assistant. All FigureFit actions are reads.
import {attachReceipts} from './lib/receipts.js'
export class AssistantMount {
  static status='waiting'
  static refresh(){
    const zh=document.documentElement.lang==='zh-CN'
    const phrases={
      waiting:['Loading the optional assistant…','正在加载助手…'],
      key:['For chat, choose your provider in AI model settings. Layout checks are ready without a key.','如需对话，请在 AI model settings 中选择服务商。校图和导出无需密钥。'],
      loaded:['The assistant is connected to this sheet.','助手已连接当前版面。'],
      failed:['Assistant unavailable. The layout editor still works.','助手暂时无法使用，仍可继续排版。']
    }
    document.getElementById('assistant-status').textContent=phrases[this.status][zh?1:0]
  }
  static async start(){
    const siteBase=new URL('./',import.meta.url).href
    this.refresh()
    try {
      const {boot}=await import('./runtime/index.js')
      const {engine}=await boot('#agent-app',{
        originUrl:siteBase,
        sandboxWorkerUrl:new URL('runtime/sandbox-worker.js',siteBase).href
      })
      // No outbound partner calls are part of this site.
      engine.onConsent=async()=> 'decline'
      this.engine=engine
      attachReceipts(engine)
      const greet=document.querySelector('#ns-msgs .ns-msg.bot')
      if (greet && engine.byokKey) greet.textContent='Ask why your current layout fails or ask me to compare the available grids.'
      this.status=(!engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey==='demo'))?'key':'loaded'
      this.refresh()
      return engine
    } catch(error) {
      this.status='failed'
      this.refresh()
      console.error('Assistant could not start',error)
      return null
    }
  }
}
if(typeof window!=='undefined') {
  window.addEventListener('figurefit-language',()=>AssistantMount.refresh())
  await AssistantMount.start()
}

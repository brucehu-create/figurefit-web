import {LETTER_BAND,LETTER_PT,MM,exact,layoutReport} from './engine.js'

export async function decodeFiles(files) {
  if(!files.length || files.length>4) throw new Error('count')
  const panels=[], sources=[]
  let total=0
  for(const file of files) {
    if (file.size>20000000) throw new Error('bytes')
    const bytes=new Uint8Array(await file.slice(0,8).arrayBuffer())
    const png=[137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n)
    const jpeg=bytes[0]===255 && bytes[1]===216 && bytes[2]===255
    if(!png && !jpeg) throw new Error('format')
    let bitmap
    try {
      bitmap=await createImageBitmap(file,{imageOrientation:'from-image'})
    } catch { throw new Error('decode') }
    try {
      const {width:w,height:h}=bitmap
      total+=w*h
      if(w*h>12000000 || total>24000000 || Math.max(w,h)>16000) throw new Error('pixels')
      if(Math.min(w,h)<2 || Math.max(w/h,h/w)>40) throw new Error('aspect')
      // Re-encode visible pixels, with orientation applied and no original metadata.
      const canvas=document.createElement('canvas')
      canvas.width=w;canvas.height=h
      canvas.getContext('2d').drawImage(bitmap,0,0)
      const encoded=canvas.toDataURL('image/png')
      if(!encoded.startsWith('data:image/png;base64,')) throw new Error('decode')
      sources.push(encoded)
      panels.push({w,h,type:null,ref:72})
      canvas.width=canvas.height=1
    } finally {bitmap.close()}
  }
  return {panels,sources}
}
export function plateSVG(result, sources) {
  const sheet=result.current
  if(sources.length!==sheet.cells.length || !sources.every(item=>/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(item))) throw new Error('Missing or invalid raster')
  const width=exact(sheet.sheet), height=exact(sheet.usedHeight)
  const lines=[
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+width+'mm" height="'+height+'mm" viewBox="0 0 '+width+' '+height+'">',
    '<title>FigureFit | '+sheet.status+' | '+sheet.cols+' × '+sheet.rows+'</title>',
    '<rect width="100%" height="100%" fill="white"/>'
  ]
  sheet.cells.forEach((cell,i)=>{
    const font=exact(LETTER_PT*MM/72)
    const labelY=exact(cell.y-LETTER_BAND+3.5)
    lines.push('<g id="panel-'+cell.id+'">',
      '<text x="'+exact(cell.x)+'" y="'+labelY+'" fill="#15181c" font-size="'+font+'" font-weight="700" font-family="Arial, sans-serif">'+cell.id+'</text>',
      '<image x="'+exact(cell.x)+'" y="'+exact(cell.y)+'" width="'+exact(cell.width)+'" height="'+exact(cell.height)+'" preserveAspectRatio="xMidYMid meet" xlink:href="'+sources[i]+'"/>',
      '</g>')
  })
  lines.push('</svg>')
  return lines.join('\n')
}
export function download(result, sources, kind) {
  const isSvg=kind==='svg'
  const data=isSvg ? plateSVG(result,sources):JSON.stringify(layoutReport(result),null,2)
  const target=document.createElement('a')
  target.href=URL.createObjectURL(new Blob([data],{type:isSvg?'image/svg+xml':'application/json'}))
  target.download='figurefit-'+result.current.sheet+'mm-'+result.current.status+'.'+(isSvg?'svg':'json')
  document.body.append(target);target.click();target.remove()
  setTimeout(()=>URL.revokeObjectURL(target.href),30000)
}

// Four synthetic coastlines, drawn from scratch on the user's device. No map tiles.
const scenes = [
  ['Mere Inlet',0.14,0.56, 1.4, 0.4],
  ['Kite Sound',0.55,0.28, 4.8, 1.7],
  ['Grey Shoal',0.12,0.25, 8.1,-0.9],
  ['East Cape',0.56,0.65,12.2, 2.2]
]
function hash(x,y) {
  let n = Math.imul(x,1597334677) ^ Math.imul(y,3812015801)
  n = Math.imul(n ^ n>>>16, 0x45d9f3b)
  return ((n ^ n>>>16) >>> 0)/4294967295
}
function noise(x,y) {
  const i=Math.floor(x), j=Math.floor(y)
  let a=x-i,b=y-j
  a=a*a*(3-2*a); b=b*b*(3-2*b)
  return (hash(i,j)*(1-a)+hash(i+1,j)*a)*(1-b)
      + (hash(i,j+1)*(1-a)+hash(i+1,j+1)*a)*b - 0.5
}
function elevation(x,y,seed,theta) {
  const u=x*Math.cos(theta)+y*Math.sin(theta), v=y*Math.cos(theta)-x*Math.sin(theta)
  const bend = Math.sin(6.5*v + seed)*.18 + Math.cos(3*v+seed)*.12
  let z=.13-Math.abs(u+bend)*.69 + Math.sin(v*11+seed)*.075
  let gain=.32
  for(let scale=3;scale<360;scale*=2.19) {
    z+=gain*noise(u*scale+3*seed,v*scale-seed)
    gain*=.49
  }
  return z
}
const water = [[196,219,225],[145,187,205],[103,156,184],[69,127,160],[47,101,141],[27,77,116],[19,62,96]]
const land = [[244,237,211],[222,223,192],[198,210,175],[178,198,163],[150,180,152],[126,159,140],[99,136,123]]
export function drawStudy(index) {
  const [label,lx,ly,seed,theta]=scenes[index]
  const canvas=document.createElement('canvas'), w=canvas.width=900,h=canvas.height=540
  const ctx=canvas.getContext('2d',{alpha:false})
  const image=ctx.createImageData(w,h)
  const stride=w+2
  const field=new Float32Array(stride*(h+2))
  for(let y=-1; y<=h; y++) for(let x=-1; x<=w; x++) {
    field[(y+1)*stride+x+1]=elevation((x-w/2)/680,(y-h/2)/680,seed,theta)
  }
  for(let y=0; y<h; y++) for(let x=0; x<w; x++) {
    const f=(y+1)*stride+x+1, i=(y*w+x)*4
    const z=field[f], step=0.044
    const dx=field[f+1]-field[f-1], dy=field[f+stride]-field[f-stride]
    const shade=Math.max(-28,Math.min(29, (dx+dy)*3400))
    const ridge=Math.abs(z-Math.round(z/step)*step)
    const edge = Math.max(0,1-ridge/Math.max(0.00055,(Math.abs(dx)+Math.abs(dy))*.41))
    const salt=(hash(x+index*11,y)-.5)*10
    const palette=z<0 ? water:land
    const color=palette[Math.min(6,Math.floor(Math.abs(z)/step))]
    const mix=shade*(z>0?1:.37)+salt-edge*(Math.abs(z)<.01?78:33)
    for(let c=0;c<3;c++) image.data[i+c]=color[c]+mix
    image.data[i+3]=255
  }
  ctx.putImageData(image,0,0)
  ctx.strokeStyle='rgba(255,255,255,.34)';ctx.lineWidth=1
  for(let x=90;x<w;x+=180) {ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke()}
  for(let y=90;y<h;y+=180) {ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke()}
  const cx=lx*w,cy=ly*h
  const side=lx<.5 ? 1:-1, bottom=ly<.5 ? 1:-1
  const size=9*w*25.4/(72*72)
  ctx.font='600 '+size+'px Arial, sans-serif'
  const length=ctx.measureText(label).width
  const start=cx+(side>0?length+12:-12), end=start+side*85
  const base=cy+bottom*92
  ctx.lineJoin='round'
  ctx.beginPath();ctx.moveTo(start,cy);ctx.lineTo(start+side*33,cy);ctx.lineTo(end,base)
  ctx.strokeStyle='white';ctx.lineWidth=7;ctx.stroke()
  ctx.strokeStyle='#132c38';ctx.lineWidth=3;ctx.stroke()
  ctx.beginPath();ctx.arc(end,base,10,0,Math.PI*2)
  ctx.fillStyle='#c9592e';ctx.fill();ctx.lineWidth=4;ctx.strokeStyle='white';ctx.stroke()
  ctx.fillStyle='rgba(255,255,252,.96)';ctx.fillRect(cx-15,cy-30,length+30,60)
  ctx.fillStyle='#0f2532';ctx.fillText(label,cx,cy+size*.35)
  return canvas.toDataURL('image/png')
}

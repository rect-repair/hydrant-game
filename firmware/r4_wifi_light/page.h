#pragma once
static const char PAGE[] = R"PHONE(<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>消火栓 · 无线调光</title><link rel="icon" href="data:,">
<style>
*{box-sizing:border-box}body{background:#f2f3f5;color:#212225;font:16px system-ui,sans-serif;margin:0}main{max-width:480px;margin:auto;padding:24px 16px}header,nav,section{display:flex;align-items:center;justify-content:space-between;gap:6px}
header{font-weight:650;font-size:14px}b{color:#c52e18;letter-spacing:1px}h1{font-size:27px;margin:16px 0}article{background:white;padding:16px;border:1px solid #dddfe3;border-radius:20px}
#dots{display:grid;grid-template-columns:repeat(12,1fr);gap:7px;padding:20px;border-radius:14px;background:#1e2023}i{display:block;aspect-ratio:1;border-radius:100%;background:#38393d}i.on{background:#ff5138;box-shadow:0 0 10px #f32;opacity:var(--v)}
section{margin:18px 0 10px;font-weight:650}output{font-size:26px;font-variant-numeric:tabular-nums}
button{color:inherit;font:600 16px system-ui;min-width:0;flex:1;background:#f1f2f4;border:1px solid transparent;padding:0;min-height:50px;border-radius:10px;touch-action:manipulation}
button[aria-pressed=true]{color:white;background:#cf341c}button:disabled{opacity:.5}p{font-size:14px;color:#62676d;line-height:1.6}#state{color:#59616b}#state.ok{color:#14724c}#state.bad{color:#ba2918}
@media(max-width:360px){button{font-size:14px}article{padding:12px}#dots{gap:5px}}
</style>
<main><header><b>HYDRANT / R4</b><span role="status" id="state">正在连接</span></header>
<h1>点阵调光</h1><article><div id="dots" aria-hidden="true"></div>
<section>亮度<output id="value">—</output></section>
<nav aria-label="亮度"><button data-l="0">关</button><button data-l="1">25%</button><button data-l="2">50%</button><button data-l="3">75%</button><button data-l="4">100%</button></nav>
<section>图案</section><nav aria-label="图案"><button data-p="H">爱心</button><button data-p="S">笑脸</button><button data-p="F">全屏</button></nav>
</article><p>点阵和 L 灯同步调光。关灯后，电源指示灯仍会亮。请保持连接 Hydrant-Light。</p></main>
<script>
const el=id=>document.getElementById(id),dots=el('dots'),state=el('state'),buttons=[...document.querySelectorAll('button')];
const rows={H:[876,2046,2046,2046,1020,504,240,96],S:[0,408,408,0,1026,516,504,0],F:Array(8).fill(4095)};
dots.innerHTML='<i></i>'.repeat(96);
let light=null,shape='H',busy=false,queued=false;
function paint(){
 el('value').textContent=light===null?'—':light*25+'%';
 dots.style.setProperty('--v',light/4);
 [...dots.children].forEach((d,i)=>d.className=light&&(rows[shape][i/12|0]&(2048>>(i%12)))?'on':'');
 buttons.forEach(b=>{b.disabled=light===null;b.setAttribute('aria-pressed',String(b.dataset.p===shape||Number(b.dataset.l)===light))});
}
async function sync(write){
 if(busy){if(write)queued=true;return}
 busy=true;
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),3500);
 if(write){state.textContent='发送中';state.className=''}
 try{
  const res=await fetch(write?'/set/'+light+shape:'/state',{method:write?'POST':'GET',headers:{'X-Hydrant':'light'},cache:'no-store',signal:ctrl.signal});
  if(!res.ok)throw Error();
  const d=await res.json();
  if(![0,1,2,3,4].includes(d.level)||!['H','S','F'].includes(d.pattern))throw Error();
  if(!queued){light=d.level;shape=d.pattern;paint();state.textContent='已连接';state.className='ok'}
 }catch(e){
  state.textContent='未收到回传 · 重连中';state.className='bad';
  if(!queued){light=null;paint()}
 }finally{clearTimeout(timer);busy=false;if(queued){queued=false;sync(true)}}
}
buttons.forEach(b=>b.onclick=()=>{
 if(b.dataset.p)shape=b.dataset.p;else light=Number(b.dataset.l);
 paint();sync(true)
});
paint();sync(false);setInterval(()=>{if(!document.hidden)sync(false)},2500);
</script></html>)PHONE";

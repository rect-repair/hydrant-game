#pragma once
static const char PAGE[] PROGMEM = R"PHONE(<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>消火栓 · S3 灯光</title><link rel="icon" href="data:,">
<style>
*{box-sizing:border-box}body{margin:0;background:#f1f3f5;color:#222427;font:16px system-ui,sans-serif}main{max-width:470px;margin:auto;padding:22px 16px}
header,section,nav,footer{display:flex;gap:8px;align-items:center;justify-content:space-between}
header,footer,small{font-size:14px;color:#535a61}header b{color:#b82f1b;letter-spacing:.06em}
h1{font-size:26px;margin:16px 0}article,details{padding:18px;border-radius:18px;background:white;border:1px solid #dddfe2}
#panel{display:flex;align-items:center;justify-content:space-around;background:#181b20;color:white;border-radius:13px;padding:25px 10px;min-height:130px}
#lamp{width:68px;height:68px;border-radius:50%;background:#34373d}output{font-size:46px;font-weight:600;font-variant-numeric:tabular-nums}section{font-weight:650;margin:20px 0 10px}
input{width:100%;height:38px;accent-color:#ce301e;cursor:pointer;margin:0 0 6px}button{flex:1;min-width:0;font:600 16px system-ui;min-height:48px;border-radius:10px;border:1px solid transparent;background:#f0f2f4;color:inherit;padding:0;touch-action:manipulation}
button[aria-pressed=true]{border-color:#24272a;background:#23262b;color:white}
button i{display:inline-block;width:12px;height:12px;background:var(--c);border:1px solid #81858b66;border-radius:50%;margin-right:5px}
details{margin:12px 0}summary{cursor:pointer;font-weight:600}p{font-size:15px;color:#56595d;line-height:1.55}footer{padding:4px}
#status.ok{color:#14734a}#status.bad{color:#b62918}fieldset{border:0;margin:0;padding:0;min-width:0}
</style>
<main><header><b>HYDRANT / S3</b><span id="status" role="status">连接中</span></header>
<h1>RGB 灯光测试</h1>
<article><div id="panel"><div id="lamp"></div><output id="val">—</output></div>
<fieldset id="controls" disabled><section><label for="dim">亮度</label><small>测试上限 96 / 255</small></section>
<input id="dim" type="range" min="0" max="100" step="1" value="0">
<nav aria-label="亮度"><button data-l="0">关</button><button data-l="25">25%</button><button data-l="50">50%</button><button data-l="100">100%</button></nav>
<section>颜色</section><nav aria-label="颜色">
<button data-c="R"><i style="--c:#ff5038"></i>红</button><button data-c="G"><i style="--c:#36c77e"></i>绿</button><button data-c="B"><i style="--c:#3689ff"></i>蓝</button><button data-c="W"><i style="--c:white"></i>白</button>
</nav></fieldset></article>
<details><summary>灯没亮？切换 RGB 引脚</summary>
<p>仅在裸板、没有外接线时切换。先试 GPIO48，再试 GPIO38。请勿短接焊盘。</p>
<nav aria-label="引脚"><button disabled data-p="48">GPIO48</button><button disabled data-p="38">GPIO38</button></nav></details>
<footer><span id="pin">—</span><span id="taps">BOOT · —</span></footer>
<p>启动后短按 BOOT，观察次数是否增加。它也会切换灯光开关。电源灯常亮属正常现象。</p></main>
<script>
const el=id=>document.getElementById(id),btns=[...document.querySelectorAll('button')],dim=el('dim');
const tint={R:'#ff4533',G:'#28dc87',B:'#3894ff',W:'#ffffff'};
let level=0,color='B',pin=48,busy=false,queued=false,drag=false,scheduled=0;
function status(text,cls=''){el('status').textContent=text;el('status').className=cls}
function enable(on){el('controls').disabled=!on;btns.forEach(b=>b.disabled=!on)}
function paint(){
 dim.value=level;el('val').textContent=level+'%';
 el('pin').textContent='GPIO'+pin;
 const l=el('lamp'),c=tint[color];
 l.style.background=level?c:'#34373d';l.style.opacity=level?0.2+level*.008:1;
 l.style.boxShadow=level?'0 0 '+(8+level*.55)+'px '+c:'none';
 btns.forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.l)===level||b.dataset.c===color||Number(b.dataset.p)===pin)))
}
async function sync(write){
 if(busy){if(write)queued=true;return}
 busy=true;
 const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),3800);
 if(write)status('发送中');
 try{
  const url=write?'/set?l='+level+'&c='+color+'&p='+pin:'/state';
  const r=await fetch(url,{method:write?'POST':'GET',headers:{'X-Hydrant':'light'},cache:'no-store',signal:ac.signal});
  if(!r.ok)throw Error();
  const d=await r.json();
  if(d.wifi!=='ready'||![48,38].includes(d.pin)||!Number.isInteger(d.level)||d.level<0||d.level>100||!['R','G','B','W'].includes(d.color))throw Error();
  if(!queued&&!drag&&!scheduled){
    level=d.level;color=d.color;pin=d.pin;paint();enable(true);
    el('taps').textContent='BOOT · '+d.taps+' 次';
    status(d.driver?'板子已响应':'灯驱动异常',d.driver?'ok':'bad')
  }
 }catch(e){status('连接中断 · 正在重试','bad');if(!queued&&!scheduled){drag=false;enable(false);el('val').textContent='—';el('lamp').style.opacity=0}}
 finally{clearTimeout(timer);busy=false;if(queued){queued=false;sync(true)}}
}
function send(){clearTimeout(scheduled);scheduled=0;sync(true)}
dim.oninput=()=>{level=Number(dim.value);paint();if(!scheduled)scheduled=setTimeout(send,120)};
dim.onpointerdown=()=>drag=true;
dim.onchange=dim.onpointerup=dim.onpointercancel=()=>{drag=false;level=Number(dim.value);send()};
btns.forEach(b=>b.onclick=()=>{
 if(b.dataset.l!==undefined)level=Number(b.dataset.l);
 if(b.dataset.c){color=b.dataset.c;if(!level)level=30}
 if(b.dataset.p){pin=Number(b.dataset.p);if(!level)level=30}
 paint();send()
});
sync(false);setInterval(()=>{if(!document.hidden&&!drag&&!scheduled)sync(false)},1200);
</script></html>)PHONE";

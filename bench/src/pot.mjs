const $=id=>document.getElementById(id);
let key,standard,pin=0;
export function inputData(d,channel){
  if(d?.pot!==1||d.cnt!==0||![0,1,2].includes(channel))return null;
  const validPair=(a,b)=>Number.isInteger(a)&&a>=0&&a<=1023&&[-1,0,1].includes(b);
  if(!validPair(d.ang,d.dir))return null;
  if(channel===0)return 'ang2' in d||'dir2' in d?null:d;
  if(!validPair(d.ang2,d.dir2))return null;
  return channel===1?d:{...d,ang:d.ang2,dir:d.dir2};
}
// Count fresh S3 frames only. After a gap, require a release before rearming.
// null means no valid BOOT data yet, or still waiting for the first release.
export function bootHoldMs(prev,boot,t){
  if(boot===0)return 0;
  if(boot!==1||prev?.holdMs==null||t-prev.t>250)return null;
  if(prev.boot===0)return 0;
  return Math.min(1000,prev.holdMs+Math.min(60,Math.max(0,t-prev.t)));
}
const valid=c=>c&&[c.left,c.right].every(n=>Number.isInteger(n)&&n>=0&&n<=1023)
 && Math.abs(c.left-c.right)>=50 && Number.isFinite(c.travel)&&c.travel>=1&&c.travel<=360;

export function reading(sample,c) {
  if(!valid(c)||sample?.pot!==1||sample.cnt!==0||!Number.isInteger(sample.ang)||
     sample.ang<0||sample.ang>1023||![-1,0,1].includes(sample.dir))return null;
  const fraction=(sample.ang-c.left)/(c.right-c.left);
  const degrees=Math.min(1,Math.max(0,fraction))*c.travel;
  const direction=sample.dir*Math.sign(c.right-c.left);
  return {degrees,direction,limit:fraction<-.03||fraction>1.03};
}
let saved=null,live=null,stage=null,sim=false;
function refresh(){
  const c=sim?standard:saved||standard;
  $('pLeft').textContent=stage?.left??c.left;
  $('pRight').textContent=stage? '—':c.right;
  $('pCal').textContent=sim?'模拟数据':stage?'已记录左端':saved?'已校准':'待校准';
  $('pBegin').textContent=stage?'重新记左端':'记录左端';
  $('pLimit').textContent=c.travel+'°';
  const step=Math.min(300,c.travel);
  $('pTicks').innerHTML=Array.from({length:41},(_,i)=>'<path d="M130 13v'+(i%5?6:13)+'" stroke="'+(i%20?'#93999d':'#d9321c')+'" stroke-width="'+(i%5?1.6:3)+'" transform="rotate('+((i/40-.5)*step)+' 130 117)"/>').join('');
}
const message=s=>$('pHelp').textContent=s;
function save(c){
  saved=c;stage=null;
  try{if(c)localStorage.setItem(key,JSON.stringify(c));else localStorage.removeItem(key)}
  catch{message('设置仅本次有效，浏览器未允许本地存储。')}
  refresh();
}
function travel(){
  const n=$('pTravel').valueAsNumber;
  if(!Number.isFinite(n)||n<1||n>360){message('总行程请填 1 至 360 度。');return null}
  return n;
}
export function initPot(mock,channel=0){
  pin=channel;
  key=pin?'hydrant-s3n16-GPIO'+pin+'-v1':'hydrant-amica-A0-v1';
  standard={left:0,right:pin?1023:195,travel:270};
  $('pBoot').hidden=$('pPins').hidden=$('s3Wires').hidden=!pin;
  $('pAmica').hidden=$('amicaWires').hidden=!!pin;
  if(pin){
    $('pSignal').textContent='GPIO'+pin;
    for(const n of [1,2]){
      $('p'+n).setAttribute('aria-pressed',String(n===pin));
      $('p'+n).onclick=()=>{if(pin!==n)initPot(sim,n)};
    }
  }
  sim=mock;live=null;stage=null;saved=null;
  try{const c=JSON.parse(localStorage.getItem(key));if(valid(c))saved=c}catch{}
  $('pTravel').disabled=$('pRestore').disabled=sim;
  $('pTravel').value=(sim?standard:saved||standard).travel;
  message(sim?'自动演示左右转动，未读取开发板。':saved?'已加载本机设置。换过电位计或接线后，请重新记录两端。':'面向旋钮，转到最左端停稳后记录，再转到最右端停稳后记录。');
  $('pBegin').onclick=()=>{
    if(!live||sim)return;
    stage={left:live.ang};refresh();message('转到最右端，停稳后点「记录右端」。');
  };
  $('pEnd').onclick=()=>{
    if(!stage||!live||sim)return;
    const t=travel();if(t==null)return;
    const c={left:stage.left,right:live.ang,travel:t};
    if(!valid(c)){message('两端读数太近，请检查 '+(pin?'GPIO'+pin:'A0')+'、GND 和供电，再转到两端重试。');return}
    message('两端已保存。转回中间，读数应接近总行程的一半。');save(c);
  };
  $('pTravel').onchange=()=>{
    const t=travel();if(t==null||sim)return;
    if(saved&&!stage){message('已更新角度换算。');save({...saved,travel:t})}
    else message('记录两端后将使用这个总行程。');
  };
  $('pRestore').onclick=()=>{
    if(sim)return;
    $('pTravel').value=270;message('已清除本机校准，重新记录左端和右端。');save(null);
  };
  refresh();showPot(null,false);
}
export function showPot(frame,stale){
  const d=inputData(frame,pin);
  const c=sim?standard:saved||standard;
  const r=reading(d,c);
  live=r&&!stale?d:null;
  if(pin){
    const lost=stale||(live&&performance.now()-live.t>250);
    const ms=lost?0:live?.holdMs??0;
    $('pBootRing').setAttribute('stroke-dashoffset',1000-ms);
    const state=lost?'信号中断':!live?'等待按键数据':
      ![0,1].includes(live.boot)?'无按键数据，请核对固件':
      !live.boot?'已松开 · 按住 1 秒':live.holdMs==null?'请先松开':
      ms===1000?'已确认 · 请松开':'按住中';
    const label=sim?'模拟 · '+state:state;
    if($('pBootState').textContent!==label)$('pBootState').textContent=label;
  }
  $('pBegin').disabled=!live||sim;
  $('pEnd').disabled=!live||!stage||sim;
  $('pRaw').textContent=live?live.ang:'—';
  $('pAngle').textContent=live?'≈ '+r.degrees.toFixed(1)+'°':'—';
  $('pMotion').textContent=stale?'信号中断':!live?'等待数据':r.direction>0?'向右转':r.direction<0?'向左转':'静止';
  $('pMotion').className=live&&r.direction?'moving':'';
  $('pFlag').textContent=live&&live.ang===1023?(pin?'已到 ADC 上限':'读数满量程，请检查限压'):live&&r.limit?'超出当前范围，请校准':sim?'模拟 · 角度示意':saved?'按记录的两端换算':'预估 · 请先记录两端';
  $('pNeedle').setAttribute('visibility',live?'visible':'hidden');
  $('pNeedle').setAttribute('transform','rotate('+(live?(r.degrees/c.travel-.5)*Math.min(300,c.travel):0)+' 130 117)');
}

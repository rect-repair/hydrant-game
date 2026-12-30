import {check, importPack,writeS3,writeUno} from './flash.mjs';
const $=s=>document.getElementById(s),repo='https://github.com/rect-repair/hydrant-game';
const board=()=>$('board').value, mode=()=>$('mode').value, esp=()=>board()==='s3', stick=()=>mode()==='stick';
const label=()=>esp()?'ESP32-S3':'Arduino Uno R3';
let pack,session=null,sim=false,busy=false,paused=false,logs=[],series=[],times=[],last=null,min=1024,max=-1,offset=0,calStart=null,simTime=0,loadId=0;
const storeKey=()=> 'hydrant-v1-'+board();
let calibration={};
function append(line) {
  logs.push(new Date().toLocaleTimeString('en-GB')+'   '+line.slice(0,240));
  if(logs.length>140) logs.shift();
}
function note(s,err=false){$('notice').textContent=s;$('notice').className=err?'error':''}
function msg(e){return e.name==='NotFoundError'?'已取消选择串口':(e.message||String(e))}
function status(s,c=''){$('status').textContent=s;$('status').className=c}
function controls(){
  const active=!!session||sim;
  for(const s of ['board','mode','versions'])$(s).disabled=busy||active;
  $('flash').disabled=busy||active||!pack;
  $('connect').disabled=busy||sim;
  $('connect').textContent=session?'断开串口':'连接串口';
  $('demo').disabled=busy||!!session;
  $('demo').textContent=sim?'退出模拟':'模拟测试';
  $('zero').disabled=$('cal').disabled=busy||!last||(!session&&!sim);
}
function config(){
  $('pinDir').textContent=esp()?(stick()?'IO4 · IO5':'IO1'):(stick()?'D4 · D5':'A0');
  $('pinWheel').textContent=esp()?'IO6 · IO7':'D2 · D3';
  $('dirTitle').textContent=stick()?'摇杆方向':'水带角度';
  try{calibration=JSON.parse(localStorage.getItem(storeKey())||'{}')}catch{calibration={}}
  reset();if(pack?.board!==board())loadPack()
}
function showPack(p,source){
  pack=p;$('version').textContent=source+' · '+p.revision.slice(0,7);
  $('version').href=repo+'/commit/'+p.revision;controls();
}
async function loadPack(){
  const id=++loadId,b=board();
  pack=null;controls();$('version').textContent='读取中';$('version').removeAttribute('href');
  try{
    const resp=window.bundledPacks ? new Response(JSON.stringify(window.bundledPacks[b])) : await fetch('./'+b+'.json',{cache:'no-store'});
    if(!resp.ok)throw Error('固件暂时不可用');
    const p=await resp.json();await check(p,b,mode());
    if(id===loadId)showPack(p,'内置');
  }catch(e){if(id===loadId){$('version').textContent='加载失败';note(msg(e)+'，可点击「切换」导入固件。',true)}}
}
function modal(title,html,action,fn){
  $('modalTitle').textContent=title;$('body').innerHTML=html;
  $('cancel').textContent=action?'取消':'关闭';$('accept').hidden=!action;$('accept').textContent=action||'';
  $('accept').disabled=false;$('accept').onclick=()=>fn?.();
  $('modal').showModal()
}
$('cancel').onclick=$('close').onclick=()=>$('modal').close();
$('guide').onclick=()=>{
  const pins=esp()?['IO4','IO5','IO1','IO6','IO7','3.3 V']:['D4','D5','A0','D2','D3','5 V'];
  modal(label()+' 接线指南','<p>先只插 USB 数据线。烧录后点击「连接串口」，观察是否每秒收到约 50 行数据。接线前断电。</p>'+
    (esp()?'<p><b>仅适用于通用 ESP32-S3，GPIO 禁接 5V。</b> 双口开发板优先插 UART，也支持原生 USB。若识别失败，按住 BOOT，点按 RESET / EN，再松开 BOOT，重新选择端口。</p>':'<p>适用于带 Optiboot 的 ATmega328P Uno R3，不适用于 R4。测试时请关闭其他串口程序。</p>')+
    '<table><tr><td>左开关 NO / 右开关 NO</td><td>'+pins[0]+' / '+pins[1]+'</td></tr><tr><td>开关 COM</td><td>GND</td></tr><tr><td>无源电位计中间滑动端</td><td>'+pins[2]+'</td></tr><tr><td>电位计固定端</td><td>'+pins[5]+' / GND</td></tr><tr><td>编码器 A / B</td><td>'+pins[3]+' / '+pins[4]+'</td></tr></table>'+
    '<p>开关用常开干触点。摇杆版和电位计版需分别烧录，切换选项仅改变显示和待刷固件。编码器先核对型号与输出电压。'+(esp()?'仅使用 3.3 V 兼容信号，禁止照搬 Uno 的 5V 上拉。':'确认是 NPN 开集电极后再按电路图接上拉电阻。')+'</p>')
};
$('versions').onclick=()=>{
  modal('固件版本','<p>网页内置已编译的测试版。新版本由 <a target="_blank" rel="noopener" href="'+repo+'/actions/workflows/hydrant-build.yml">GitHub Actions</a> 编译。登录 GitHub，选择成功的运行，下载 hydrant-'+board()+'，在这里导入 ZIP 或解压后的 JSON。</p><p>只使用本项目可信的构建包。导入只在本次页面有效，不会立即写入开发板。</p><input type="file" id="file" accept=".zip,.json"><button id="restore">恢复内置版本</button><p id="warn"></p>','导入',async()=>{
    const f=$('file').files[0]; if(!f){$('warn').textContent='请先选择固件包';return}
    const id=++loadId;
    try{const p=await importPack(f,board());if(id!==loadId||!$('modal').open)return;showPack(p,'导入');$('modal').close();note('固件包已校验。请核对版本后再烧录。')}catch(e){$('warn').textContent=msg(e)}
  });
  $('restore').onclick=()=>{$('modal').close();loadPack();note('已切回网页内置固件。')}
};
function serialOK(){
  if(navigator.serial && document.permissionsPolicy?.allowsFeature('serial')!==false && document.featurePolicy?.allowsFeature('serial')!==false)return true;
  note('此窗口无法访问 USB。请用电脑 Chrome 或 Edge 独立打开。若仍失败，点页脚「离线版」，保存后用 Chrome 打开。',true);return false;
}
$('flash').onclick=()=>{
  if(!serialOK())return;
  modal('确认烧录 · '+label(),'<p>'+ (stick()?'街机摇杆':'电位计')+' + 编码器　/　'+pack.revision.slice(0,7)+'</p><p><b>将覆盖板上的原程序。'+(esp()?'也会改写引导程序和分区表，原数据可能丢失。':'')+'</b> 确认已备份，断开执行器，写入过程中不要拔线。</p><p>'+(esp()?'仅适用于 ≥ 4 MB、支持 DIO 的通用 ESP32-S3 测试板。请勿用于 OPI Flash、启用安全启动或闪存加密的设备。':'仅适用于 Arduino Uno R3，ATmega328P + Optiboot。')+'</p><label class="check"><input type="checkbox" id="ack">我已核对板型，允许覆盖原程序</label>','选择串口并烧录',()=>{if($('ack').checked){$('modal').close();flash()}});
  $('accept').disabled=true;$('ack').onchange=()=>$('accept').disabled=!$('ack').checked;
};
async function flash(){
  busy=true;controls();
  const guard=e=>{e.preventDefault();e.returnValue=''};
  try{
    const port=await navigator.serial.requestPort();
    window.addEventListener('beforeunload',guard);
    const files=await check(pack,board(),mode());
    status('烧录中','sim');
    $('progress').hidden=false;
    await (esp()?writeS3:writeUno)(port,files,(n,s)=>{$('progress').value=n;note(s+'　'+n+'% · 请勿拔线')});
    append('固件写入并校验成功 · '+label()+' '+pack.revision.slice(0,7));
    note('烧录并校验成功。请点按 RESET / EN，然后「连接串口」查看数据。');
  }catch(e){note(msg(e)+(e.name==='NotFoundError'?'':'。关闭其他串口软件，按「接线指南」检查后重试。'),true);append(msg(e))}
  finally{window.removeEventListener('beforeunload',guard);busy=false;$('progress').hidden=true;status('未连接');controls()}
}
function reset(){
  last=null;times=[];series=[];min=1024;max=-1;offset=0;calStart=null;
  $('ang').textContent=$('cnt').textContent=$('direction').textContent=$('turns').textContent='—';
  $('marker').hidden=true;$('stick').style.transform=$('wheel').style.transform='none';
  $('range').textContent='等待数据';$('fps').textContent='— Hz';
  $('calInfo').textContent=calibration.cpr?calibration.cpr+' 计数 / 圈':'每圈计数未校准';
  controls()
}
function sample(line){
  append(line);
  let d;try{d=JSON.parse(line)}catch{return}
  if(!d||!Number.isInteger(d.ang)||d.ang<0||d.ang>1023||!Number.isSafeInteger(d.cnt))return;
  const now=performance.now(),diff=last?d.cnt-last.cnt:0;
  times.push(now);series.push({t:now,a:d.ang,v:diff});
  min=Math.min(min,d.ang);max=Math.max(max,d.ang);
  if(!last){if(!sim){status('接收中','live');note('串口已连接。若输入模式与板上固件不符，断开后切换。')} }
  const first=!last;last={...d,t:now};if(first)controls();
}
function render(){
  const now=performance.now();
  times=times.filter(t=>t>now-1000);series=series.filter(p=>p.t>now-8000);
  if(last){
    const {ang,cnt}=last;
    const pos=stick()||sim?[0,512,1023]:calibration.pos||[0,512,1023];
    const [l,m,r]=pos;
    const side=(ang-m)*(r-m)>0;
    const x=Math.max(-1,Math.min(1,(ang-m)/(side?r-m:m-l)));
    $('marker').hidden=false;$('marker').style.left=(x+1)*50+'%';
    $('ang').textContent=ang;$('cnt').textContent=cnt;
    $('direction').textContent=stick()?(x<-.15?'向左':x>.15?'向右':'居中'):(sim||calibration.pos?(x*30).toFixed(1)+'°':'待校准');
    $('stick').style.transform='rotate('+x*48+'deg)';
    const cpr=sim?600:calibration.cpr, turn=(cnt-offset)/(cpr||600);
    $('wheel').style.transform='rotate('+(turn*360%360)+'deg)';
    $('turns').textContent=cpr?turn.toFixed(2)+' 圈':(cnt-offset)+' 脉冲';
    $('calInfo').textContent=sim?'模拟 · 600 计数 / 圈':cpr?cpr+' 计数 / 圈':'示意旋转 · 待校准';
    $('range').textContent='范围 '+min+' – '+max;$('fps').textContent=times.length+' Hz';
    if(session&&now-last.t>1800)status('数据中断','sim');else if(session)status('接收中','live')
  }
  const canvas=$('chart'),g=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  g.clearRect(0,0,w,h);g.strokeStyle='#e4e6e9';g.lineWidth=1.5;
  for(let i=0;i<=8;i++){g.beginPath();g.moveTo(i*w/8,0);g.lineTo(i*w/8,h);g.moveTo(0,i*h/8);g.lineTo(w,i*h/8);g.stroke()}
  for(const key of ['a','v']){
    g.strokeStyle=key==='a'?'#e83d24':'#227c92';g.lineWidth=4;g.beginPath();let prev=0;
    for(const p of series){
      const x=w*(1-(now-p.t)/8000),y=key==='a'?6+(h-12)*(1-p.a/1023):h/2-Math.max(-140,Math.min(140,p.v*8));
      if(p.t-prev>200)g.moveTo(x,y);else g.lineTo(x,y);prev=p.t
    }g.stroke()
  }
  if(!paused){const el=$('logs'),lines=logs.join('\n');if(el.textContent!==lines){el.textContent=lines;el.scrollTop=el.scrollHeight}}
}
async function monitor(){
  if(session){session.stop=true;await session.reader.cancel().catch(()=>{});return}
  if(!serialOK())return;
  busy=true;controls();let port,reader;
  try{
    port=await navigator.serial.requestPort();
    await port.open({baudRate:115200});
    reader=port.readable.getReader();session={reader,stop:false};
    busy=false;logs=[];paused=false;$('pause').textContent='暂停';reset();status('等待数据','sim');note('串口已打开。若没有数据，请按 RESET / EN 或确认已烧录所选固件。');
    const decoder=new TextDecoder();let buf='';
    while(!session.stop){
      const {value,done}=await reader.read();if(done)break;
      buf+=decoder.decode(value,{stream:true});const rows=buf.split('\n');buf=rows.pop().slice(-2048);
      for(const row of rows)if(row.trim())sample(row.trim());
    }
    note('串口已断开。')
  }catch(e){note(msg(e),true)}
  finally{
    busy=true;controls();reader?.releaseLock();if(port?.readable || port?.writable)await port.close().catch(()=>{});
    session=null;busy=false;status('未连接');reset()
  }
}
$('connect').onclick=monitor;
$('demo').onclick=()=>{
  sim=!sim;simTime=0;logs=[];paused=false;$('pause').textContent='暂停';reset();status(sim?'模拟中':'未连接',sim?'sim':'');
  note(sim?'模拟数据 · 未连接实体板。按住键盘左右方向键可控制摇杆，松手恢复自动演示。':'已退出模拟。首次使用请先烧录固件。')
};
let key=0;
window.addEventListener('keydown',e=>{if(sim&&['ArrowLeft','ArrowRight'].includes(e.key)&&!$('modal').open){e.preventDefault();key=e.key==='ArrowLeft'?-1:1}});
window.addEventListener('keyup',()=>key=0);window.addEventListener('blur',()=>key=0);
setInterval(()=>{if(!sim)return;simTime+=.02;
  const x=key||Math.sin(simTime*1.7);
  const ang=stick()?(x<-.48?0:x>.48?1023:512):Math.round(511.5*(1+x));
  sample(JSON.stringify({ang,cnt:Math.round(430*Math.sin(simTime*1.15))}))
},20);
$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'继续':'暂停'};
$('clear').onclick=()=>{logs=[];$('logs').textContent=''};
$('zero').onclick=()=>{if(last)offset=last.cnt};
$('resetRange').onclick=()=>{min=last?.ang??1024;max=last?.ang??-1;series=[]};
$('cal').onclick=()=>{
  if(!last)return;
  if(sim){note('模拟模式按每圈 600 计数演示。连接实板后可以保存校准。');return}
  modal('校准 · '+label(),'<p>将阀门停在标记位置，点「记录起点」，顺时针转一圈，点「记录终点」。</p><button id="start">记录起点</button> <button id="end" disabled>记录终点</button><p>顺时针每圈计数（可为负）</p><input id="cpr" type="number" value="'+(calibration.cpr||'')+'">'+(stick()?'':'<p>把水带分别转到 −30°、0°、+30°，点对应按钮记录。</p><div class="hgroup"><button id="l">左</button><button id="m">中</button><button id="r">右</button></div><p id="xyz"></p>')+'<p id="warn"></p>','保存',()=>{
    const value=$('cpr').value,cpr=Number(value);
    if(value&&(!Number.isSafeInteger(cpr)||!cpr)){$('warn').textContent='请填写非零整数';return}
    if(!stick()&&pos.some(v=>v!=null)&&(!pos.every(Number.isInteger)||(pos[1]-pos[0])*(pos[2]-pos[1])<=0)){$('warn').textContent='请完整记录左、中、右，中点应位于两端之间。';return}
    calibration={cpr,pos:pos.every(Number.isInteger)?pos:null};
    try{localStorage.setItem(storeKey(),JSON.stringify(calibration));note('校准已保存到当前浏览器。')}catch{note('仅本次有效，浏览器未允许本地保存。')}
    $('modal').close()
  });
  const pos=calibration.pos?.slice()||[null,null,null];
  $('start').onclick=()=>{if(last){calStart=last.cnt;$('end').disabled=false;$('warn').textContent='已记录起点 '+calStart}};
  $('end').onclick=()=>{if(last&&calStart!==null){$('cpr').value=last.cnt-calStart;$('warn').textContent='已记录差值'}};
  if(!stick()){
    const show=()=>$('xyz').textContent=pos.map(x=>x??'—').join(' / ');
    ['l','m','r'].forEach((id,i)=>$(id).onclick=()=>{if(last){pos[i]=last.ang;show()}});show()
  }
};
function marks(id,count,make){$(id).innerHTML=Array.from({length:count},(_,i)=>make(i)).join('')}
marks('ticks',25,i=>'<path d="M150 16v'+(i%6?6:13)+'" stroke="'+(i%12?'#b1b5b8':'#df351c')+'" stroke-width="2" transform="rotate('+(i-12)*4+' 150 135)"/>');
marks('ring',60,i=>'<path d="M150 8v'+(i%5?4:9)+'" stroke="#aeb1b4" stroke-width="1.5" transform="rotate('+i*6+' 150 85)"/>');
marks('spokes',5,i=>'<g transform="rotate('+i*72+' 150 85)"><path d="M150 88L150 33" stroke="#a92615" stroke-width="15"/><path d="M150 85L150 30" stroke="#f04829" stroke-width="12"/></g>');
$('board').onchange=$('mode').onchange=()=>{config();note('已切换待烧录配置。请选择与实体板一致的固件。')};
config();append('就绪 · 连接设备或点击「模拟测试」');render();setInterval(render,70);

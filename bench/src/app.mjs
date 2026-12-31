import {initPot,showPot,inputData,bootHoldMs} from './pot.mjs';
import bootGame from '../Hydrant-BOOT.html';
import {phoneSetup,useKey,queryKey,showReading,clearKey,personalizeR4} from './phone.mjs';
import {filters,isR4,writeR4} from './r4.mjs';
import {check, importPack,writeEsp,writeUno} from './flash.mjs';
const $=s=>document.getElementById(s),repo='https://github.com/rect-repair/hydrant-game';
// Keep the tested game available even in a standalone offline bench.
$('bootGame').href='data:text/html;charset=utf-8;base64,'+bootGame;
const board=()=>$('board').value, mode=()=>$('mode').value, n16=()=>board()==='s3n16',esp=()=>board()==='s3'||n16(),wifi=()=>mode()==='wifi', stick=()=>mode()==='stick';
const amica=()=>board()==='amica',b5k=()=>amica()||(n16()&&mode()==='pot');
const r4=()=>board()==='r4',lights=()=>r4()&&mode()==='lights';
const label=()=>amica()?'NodeMCU Amica · ESP8266':n16()?'ESP32-S3 N16R8':r4()?'Arduino UNO R4 WiFi':esp()?'ESP32-S3':'Arduino Uno R3';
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
const patterns={H:[0x36C,0x7FE,0x7FE,0x7FE,0x3FC,0x1F8,0x0F0,0x060],h:[0,0x198,0x3FC,0x3FC,0x1F8,0x0F0,0x060,0],S:[0,0x198,0x198,0,0x402,0x204,0x1F8,0],O:Array(8).fill(0)};
const patternButtons=document.querySelectorAll('[data-pattern]');
let received=0,simPattern='H',simBig=1;
function display(code,big,source){
  const rows=patterns[code==='H'&&!big?'h':code];
  marks('matrix',96,i=>'<i class="'+((rows[Math.floor(i/12)]>>(11-i%12))&1?'on':'')+'"></i>');
  const title=source+' · '+({H:'爱心',S:'笑脸',O:'熄灯'})[code];
  $('lightState').textContent=title;$('matrix').setAttribute('aria-label',title);
  for(const b of patternButtons)b.setAttribute('aria-pressed',String(b.dataset.pattern===code));
}
for(const b of patternButtons)b.onclick=async()=>{
  const code=b.dataset.pattern;
  if(sim){simPattern=code;simBig=1;display(code,1,'模拟');return}
  if(!lights()||!session||!received)return;
  let w;
  try{w=session.port.writable.getWriter();await w.write(new TextEncoder().encode(code))}
  catch(e){note(msg(e),true)}finally{w?.releaseLock()}
};
async function choosePort(){
  const port=await navigator.serial.requestPort(r4()?{filters}:{});
  if(isR4(port)!==r4())throw Error('所选端口和板型不一致。UNO R4 WiFi 请使用专用选项');
  return port;
}
function controls(){
  for(const b of patternButtons)b.disabled=busy||!lights()||(!sim&&(!session||!received));
  const active=!!session||sim;
  for(const s of ['board','mode','versions'])$(s).disabled=busy||active;
  $('flash').disabled=busy||active||!pack?.images?.[mode()];
  $('demo').hidden=wifi();
  $('connect').disabled=busy||sim;
  $('connect').textContent=session?'断开串口':'连接串口';
  $('demo').disabled=busy||!!session;
  $('demo').textContent=sim?'退出模拟':'模拟测试';
  $('zero').disabled=$('cal').disabled=busy||!last||(!session&&!sim);
}
function config(){
  $('lightOption').disabled=$('lightOption').hidden=!r4();
  $('wifiOption').disabled=$('wifiOption').hidden=!(r4()||n16());
  $('potOption').disabled=$('potOption').hidden=false;
  $('stickOption').disabled=$('stickOption').hidden=n16()||amica();
  $('potOption').textContent=(amica()||n16())?'B5K 角度与转向':'电位计';
  if(amica())$('mode').value='pot';
  else if(n16()){if(mode()!=='pot')$('mode').value='wifi'}
  else if(!r4()&&(mode()==='lights'||wifi()))$('mode').value='stick';
  $('potPanel').hidden=!b5k();
  $('phonePanel').hidden=!wifi();clearKey();
  $('lightsPanel').hidden=!lights();$('sensors').hidden=lights()||wifi()||b5k();
  $('heading').textContent=lights()?'点阵测试':'传感器监测';
  note(lights()?'只需 USB-C 数据线，无需连接 WiFi 或传感器。首次使用请点「烧录固件」，会覆盖板上原程序。':'请选择与实体板一致的固件。已烧录的板子可以直接连接串口。');
  if(wifi()){
    $('heading').textContent='手机 WiFi 调光';
    note('首次使用请先烧录，再连接串口读取热点密码。手机不需要安装 App。');
  }
  if(amica()){
    $('heading').textContent='电位计测试';
    note(preferManual?'手动模式已选。先点「烧录固件」并选择 CP2102，等按键提示出现后再操作开发板。':'首次使用请先烧录，再连接串口。断电换线，中脚接 A0，右脚串 22 kΩ 电阻接 3V3。');
  }
  if(n16()&&b5k()){
    $('heading').textContent='电位计测试';
    note('B5K 双路测试 · 选择接线对应的 GPIO。正常启动后，按住 BOOT 约 1 秒检查确认环。');
  }
  $('pinDir').textContent=esp()?(stick()?'IO4 · IO5':'IO1'):(stick()?'D4 · D5':'A0');
  $('pinWheel').textContent=esp()?'IO6 · IO7':'D2 · D3';
  $('dirTitle').textContent=stick()?'摇杆方向':'水带角度';
  try{calibration=JSON.parse(localStorage.getItem(storeKey())||'{}')}catch{calibration={}}
  reset();if(pack?.board!==board())loadPack();else if(!pack.images?.[mode()])note('此版本没有所选程序，请在「切换」中恢复内置版本。',true)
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
  if(n16()&&b5k())return modal('ESP32-S3 N16R8 · B5K','<p>先拔 USB，面向轴端，三个焊脚朝下。左脚接 GND，中脚接 GPIO1 或 GPIO2，右脚接 3V3。不可接 5V。若右端提前达到 1023，可给红线串联 1 kΩ 后重新校准。</p><p>用一根 USB 数据线，优先连接 UART 口。选「烧录固件」。若无法连接，按住 BOOT，短按 RST 后继续按住 BOOT，等识别成功再松开。完成后点按 RST 并连接串口。</p><p>选绿线所接引脚，再记录左右端点。两路校准独立保存。悬空输入的数字无效。界面按总行程换算角度，默认 270° 仅供估算。</p>');
  if(amica())return modal('NodeMCU Amica · B5K','<p>先拔 USB。电位计左脚接 GND，中脚接 A0，右脚通过一只 22 kΩ 串联电阻接 3V3。不可接 5V。不要把 D、SD、GPIO4 当成地线或模拟输入。</p><p>22 kΩ 是保守的首次测试接法。按 5 kΩ 计算，滑动端最高约 0.61 V。标准 NodeMCU 1.0 板有分压，读数通常只用到约 0–195，记录两端后仍可显示完整行程。只有确认板上有 220 kΩ / 100 kΩ 分压时，才可把 22 kΩ 换成 1 kΩ 来提高分辨率，再重新校准。</p><p>用 Micro-USB 数据线连接电脑，选 CP2102 串口。若自动连接失败，再次点「烧录固件」，勾选「手动进入下载模式」。选择串口后等弹窗提示，按住 FLASH，点按 RST，一秒后松开 FLASH 并继续。完成后松开 FLASH，点按 RST，再连接串口。</p><p>面向轴端，先记录左端，再记录右端。即使顺时针读数递减，也会自动校正方向。B5K 不能确定总行程，默认按 270° 估算。读数连续约 180 毫秒没有明显变化就显示静止。</p>');
  if(wifi())return modal(label()+' · 手机调光','<p>只接 USB 数据线，移除外接线和其他供电。'+(n16()?'优先用靠近串口芯片的 UART 口。若连接超时，按住 BOOT，点按 RST，再松开 BOOT 后重试。烧录结束后松开 BOOT，点按 RST。':'烧录后等待约 10 秒，板上出现爱心。')+'</p><p>点「连接串口」读取本机热点密码。手机先扫码连热点，再扫第二个码打开控制页。提示无网络时保持连接。热点可用期间，连入的设备都能控制灯光。测试后断电即可关闭热点。</p>');
  if(lights())return modal('UNO R4 WiFi · 点阵测试','<p>用 USB-C 数据线直连电脑，关闭其他串口软件。选择「板载点阵」，点「烧录固件」，核对板型并选择对应的串口。</p><p>看到点阵上的爱心一大一小跳动后，点「连接串口」，再点「笑脸」。网页收到板子的回传才会更新图案。</p><p>若未出现端口，请换数据线或 USB 口。超时可快速按两次 RESET 后重试。请勿用 ESP32-S3 模式烧录此板。</p>');
  const pins=esp()?['IO4','IO5','IO1','IO6','IO7','3.3 V']:['D4','D5','A0','D2','D3','5 V'];
  modal(label()+' 接线指南','<p>先只插 USB 数据线。烧录后点击「连接串口」，观察是否每秒收到约 50 行数据。接线前断电。</p>'+
    (esp()?'<p><b>仅适用于通用 ESP32-S3，GPIO 禁接 5V。</b> 双口开发板优先插 UART，也支持原生 USB。若识别失败，按住 BOOT，点按 RESET / EN，再松开 BOOT，重新选择端口。</p>':r4()?'<p>请使用 UNO R4 WiFi 自带的 USB-C 接口。摇杆与电位计测试会替换点阵程序。</p>':'<p>适用于带 Optiboot 的 ATmega328P Uno R3，不适用于 R4。测试时请关闭其他串口程序。</p>')+
    '<table><tr><td>左开关 NO / 右开关 NO</td><td>'+pins[0]+' / '+pins[1]+'</td></tr><tr><td>开关 COM</td><td>GND</td></tr><tr><td>无源电位计中间滑动端</td><td>'+pins[2]+'</td></tr><tr><td>电位计固定端</td><td>'+pins[5]+' / GND</td></tr><tr><td>编码器 A / B</td><td>'+pins[3]+' / '+pins[4]+'</td></tr></table>'+
    '<p>开关用常开干触点。摇杆版和电位计版需分别烧录，切换选项仅改变显示和待刷固件。编码器先核对型号与输出电压。'+(esp()?'仅使用 3.3 V 兼容信号，禁止照搬 Uno 的 5V 上拉。':'确认是 NPN 开集电极后再按电路图接上拉电阻。')+'</p>')
};
$('versions').onclick=()=>{
  modal('固件版本','<p>网页内置已编译的测试版。新版本由 <a target="_blank" rel="noopener" href="'+repo+'/actions/workflows/hydrant-build.yml">GitHub Actions</a> 编译。登录 GitHub，选择成功的运行，下载 hydrant-'+board()+'，在这里导入 ZIP 或解压后的 JSON。</p><p>只使用本项目可信的构建包。导入只在本次页面有效，不会立即写入开发板。</p><input type="file" id="file" accept=".zip,.json"><button id="restore">恢复内置版本</button><p id="warn"></p>','导入',async()=>{
    const f=$('file').files[0]; if(!f){$('warn').textContent='请先选择固件包';return}
    const id=++loadId;
    try{const p=await importPack(f,board());if(id!==loadId||!$('modal').open)return;await check(p,board(),mode());showPack(p,'导入');$('modal').close();note('固件包已校验。请核对版本后再烧录。')}catch(e){$('warn').textContent=msg(e)}
  });
  $('restore').onclick=()=>{$('modal').close();loadPack();note('已切回网页内置固件。')}
};
function serialOK(){
  if(navigator.serial && document.permissionsPolicy?.allowsFeature('serial')!==false && document.featurePolicy?.allowsFeature('serial')!==false)return true;
  note('此窗口无法访问 USB。请用电脑 Chrome 或 Edge 独立打开。若仍失败，点页脚「离线版」，保存后用 Chrome 打开。',true);return false;
}
let preferManual=new URLSearchParams(location.search).get('reset')==='manual';
function manualStep(){
  status('等待按键','sim');
  note('串口已打开，请按弹窗提示操作。尚未写入。');
  return new Promise((resolve,reject)=>{
    let ready=false;
    modal('手动进入下载模式',
      '<p>串口已打开。保留 USB 连接，不要插拔其他接线。</p>'+
      '<ol><li>按住板上的 <b>FLASH</b>。</li><li>保持按住 FLASH，短按一下 <b>RST</b> 并松开 RST。</li><li>等一秒，松开 FLASH，再点下方按钮。</li></ol>'+
      '<p>两颗按钮都松开以后再继续。网页会直接尝试握手。</p>',
      '已按完，继续烧录',()=>{ready=true;$('modal').close()});
    $('modal').addEventListener('close',()=>{
      if(ready){status('识别芯片','sim');note('正在等待 ESP8266 回应，请勿拔线。');resolve()}
      else reject(new DOMException('已取消，本次没有写入。','AbortError'));
    },{once:true});
  });
}
$('flash').onclick=()=>{
  if(!serialOK())return;
  modal('确认烧录 · '+label(),'<p>'+ (b5k()?'B5K 角度与转向':wifi()?'手机 WiFi 调光':lights()?'板载点阵 · 跳动爱心':(stick()?'街机摇杆':'电位计')+' + 编码器')+'　/　'+pack.revision.slice(0,7)+'</p><p><b>将覆盖板上的原程序。'+(esp()?'也会改写引导程序和分区表，原数据可能丢失。':'')+'</b> 确认已备份，断开执行器，写入过程中不要拔线。</p><p>'+(amica()?'仅适用于 ESP8266、4 MB DIO 的 NodeMCU 1.0。选 CP2102 串口。':n16()?'仅用于支持 DIO 的 16 MB ESP32-S3。'+(b5k()?'B5K 信号接 GPIO1 或 GPIO2，供电 3V3。':'灯光使用 GPIO48，可选 GPIO38。')+'禁止用于 OPI Flash、启用安全启动或闪存加密的设备。':esp()?'仅适用于 ≥ 4 MB、支持 DIO 的通用 ESP32-S3 测试板。请勿用于 OPI Flash、启用安全启动或闪存加密的设备。':r4()?'仅适用于 Arduino UNO R4 WiFi。通过 USB 写入 RA4M1 主控。':'仅适用于 Arduino Uno R3，ATmega328P + Optiboot。')+'</p>'+(amica()?'<p><label class="check"><input type="checkbox" id="manualReset">手动进入下载模式</label><br>自动连接失败时勾选。先选串口，再按弹窗提示操作 FLASH 和 RST。</p>':'')+'<label class="check"><input type="checkbox" id="ack">我已核对板型，允许覆盖原程序</label>','选择串口并烧录',()=>{if($('ack').checked){if(amica())preferManual=$('manualReset').checked;$('modal').close();flash()}});
  if(amica())$('manualReset').checked=preferManual;
  $('accept').disabled=true;$('ack').onchange=()=>$('accept').disabled=!$('ack').checked;
};
async function flash(){
  busy=true;controls();
  const guard=e=>{e.preventDefault();e.returnValue=''};
  try{
    const port=await choosePort();
    window.addEventListener('beforeunload',guard);
    const files=await check(pack,board(),mode());
    if(wifi()&&r4())personalizeR4(files);
    status('烧录中','sim');
    $('progress').hidden=false;
    const outcome=await (r4()?writeR4:(esp()||amica())?writeEsp:writeUno)(port,files,(n,s)=>{$('progress').value=n;note(s+'　'+n+'% · 请勿拔线')},board(),amica()&&preferManual?manualStep:null);
    const result=outcome?.verified===false?'写入结束，当前引导程序未提供回读校验':'烧录并校验成功';
    append(result+' · '+label()+' '+pack.revision.slice(0,7));
    note(result+(n16()&&b5k()?'。松开 BOOT，点按 RST，再点「连接串口」查看 B5K。':amica()?'。松开 FLASH，点按 RST，再点「连接串口」。':wifi()?(n16()?'。松开 BOOT，点按 RST，再点「连接串口」获取热点密码。':'。等约 10 秒，再点「连接串口」获取热点密码。'):lights()?'。看到板上爱心跳动后，点「连接串口」试试笑脸。':'。请点按 RESET / EN，然后「连接串口」查看数据。'));
  }catch(e){
    let message=msg(e);
    if(n16()&&message.includes('Failed to connect with the device')){
      message='未与 ESP32-S3 握手。只接一根 USB 数据线，优先用 UART 口。按住 BOOT，短按 RST，继续按住 BOOT 重试烧录，识别成功后松开。';
    }else if(amica()&&message.includes('Failed to connect with the device')){
      message=preferManual?'串口已打开，但 ESP8266 没有回应下载请求。尚未写入。请断电移除所有外接线，确认 CP2102 对应这块板，再换 USB 数据线或接口测试。':'串口已打开，未能与 ESP8266 握手。尚未写入。再次点「烧录固件」将默认勾选手动模式，请在选完端口后按提示操作。';
      preferManual=true;
    }else if(!['NotFoundError','AbortError'].includes(e.name))message+='。关闭其他串口软件，按「接线指南」检查后重试。';
    note(message,true);append(message)
  }
  finally{window.removeEventListener('beforeunload',guard);busy=false;$('progress').hidden=true;status('未连接');controls()}
}
function pinChoice(){return $('p2').getAttribute('aria-pressed')==='true'?2:1}
function reset(){
  received=0;simPattern='H';simBig=1;
  if(b5k())initPot(sim,n16()?(pinChoice()||1):0);
  if(wifi())phoneSetup(n16());
  if(lights())display('H',1,sim?'模拟':session?'等待回传':'预览');
  last=null;times=[];series=[];min=1024;max=-1;offset=0;calStart=null;
  $('ang').textContent=$('cnt').textContent=$('direction').textContent=$('turns').textContent='—';
  $('marker').hidden=true;$('stick').style.transform=$('wheel').style.transform='none';
  $('range').textContent='等待数据';$('fps').textContent='— Hz';
  $('calInfo').textContent=calibration.cpr?calibration.cpr+' 计数 / 圈':'每圈计数未校准';
  controls()
}
function sample(line){
  if(!line.includes('apKey'))append(line);
  let d;try{d=JSON.parse(line)}catch{return}
  if(wifi()){
    if(d?.apKey){
      if(received&&useKey(d.apKey))note('手机先扫左侧热点码，再扫右侧控制页码。保持开发板供电。');
      return;
    }
    if(!d?.wifi){if(d?.matrix||Number.isInteger(d?.ang))note('板上仍在运行其他程序。请先断开串口，烧录手机 WiFi 调光。',true);return}
    if(d.wifi==='starting'){status('热点启动中','sim');return}
    if(!showReading(d,n16())){
      clearKey();status('请检查','sim');note('请核对固件和板型。启动状态 · '+d.wifi,true);return;
    }
    if(!received)note('热点已启动，正在通过 USB 读取密码。');
    received=performance.now();status('热点已就绪','live');
    if(session)queryKey(session.port).catch(()=>note('读取密码失败，请重连串口。',true));
    return;
  }
  if(lights()){
    if(!['H','S','O'].includes(d?.matrix)||![0,1].includes(d.big))return;
    const first=!received;received=performance.now();
    display(d.matrix,d.big,sim?'模拟':'板上回传');
    if(first&&!sim){status('接收中','live');note('已收到点阵程序的回传。点击下方按钮切换图案。');controls()}
    return;
  }
  if(b5k()){
    if(!inputData(d,n16()?1:0)){
      if(!last&&n16()&&(d?.wifi||Number.isInteger(d?.ang)))note('收到其他程序的数据。请断开串口，选择 N16R8 的 B5K 程序再烧录。',true);
      return;
    }
    if(!last&&!sim)note(n16()?'已收到两路数据。选择绿线所接引脚，依次记录左端和右端。未接的通道请忽略。':'已收到 A0 数据。面向旋钮，依次记录最左和最右两个位置。');
    const t=performance.now();
    last={...d,t,holdMs:bootHoldMs(last,d.boot,t)};return;
  }
  if(!d||!Number.isInteger(d.ang)||d.ang<0||d.ang>1023||!Number.isSafeInteger(d.cnt))return;
  const now=performance.now(),diff=last?d.cnt-last.cnt:0;
  times.push(now);series.push({t:now,a:d.ang,v:diff});
  min=Math.min(min,d.ang);max=Math.max(max,d.ang);
  if(!last){if(!sim){status('接收中','live');note('串口已连接。若输入模式与板上固件不符，断开后切换。')} }
  const first=!last;last={...d,t:now};if(first)controls();
}
function render(){
  const now=performance.now();
  if(wifi()&&session&&received&&now-received>4200){
    received=0;clearKey();status('回传中断','sim');$('telemetry').textContent='等待新数据';note('USB 回传中断，请检查串口。手机已连接时可继续测试。')
  }
  if(lights()&&session&&received&&now-received>2200){
    received=0;status('数据中断','sim');$('lightState').textContent='回传中断 · 上次画面';controls()
  }
  times=times.filter(t=>t>now-1000);series=series.filter(p=>p.t>now-8000);
  if(b5k()){
    const stale=!!last&&now-last.t>1800;
    showPot(last,stale);
    if(session&&last)status(stale?'数据中断':'接收中',stale?'sim':'live');
  }else if(last){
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
    port=await choosePort();
    await port.open({baudRate:115200});
    reader=port.readable.getReader();session={port,reader,stop:false};
    busy=false;logs=[];paused=false;$('pause').textContent='暂停';reset();status('等待数据','sim');note(b5k()?'串口已打开，等待 B5K 程序的数据。若还没烧录成功，请断开串口再点「烧录固件」。':'串口已打开。若没有数据，请按 RESET / EN 或确认已烧录所选固件。');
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
  if(b5k()){note(sim?'模拟数据 · 未连接实板。旋钮在左右端各停留一秒。':'已退出模拟。请烧录或连接已写入的板子。');return}
  if(lights()){note(sim?'正在模拟点阵，未连接实体板。退出模拟后可以烧录。':'已退出模拟。请烧录固件或连接串口。');return}
  note(sim?'模拟数据 · 未连接实体板。按住键盘左右方向键可控制摇杆，松手恢复自动演示。':'已退出模拟。首次使用请先烧录固件。')
};
let key=0;
window.addEventListener('keydown',e=>{if(sim&&['ArrowLeft','ArrowRight'].includes(e.key)&&!$('modal').open){e.preventDefault();key=e.key==='ArrowLeft'?-1:1}});
window.addEventListener('keyup',()=>key=0);window.addEventListener('blur',()=>key=0);
setInterval(()=>{if(!sim)return;simTime+=.02;
  if(lights()){
    if(simTime>=.45){simTime=0;if(simPattern==='H')simBig=1-simBig;sample(JSON.stringify({matrix:simPattern,big:simBig}))}
    return;
  }
  if(b5k()){
    const t=simTime%8;
    const pos=t<3?t/3:t<4?1:t<7?(7-t)/3:0;
    const dir=t<3?1:t<4?0:t<7?-1:0;
    const frame={pot:1,ang:Math.round((n16()?1023:195)*pos),cnt:0,dir};
    if(n16()){frame.ang2=1023-frame.ang;frame.dir2=-dir;frame.boot=t>=2.8&&t<4.2?1:0}
    sample(JSON.stringify(frame));
    return;
  }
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
$('board').onchange=()=>{if(r4())$('mode').value='lights';config()};
$('mode').onchange=config;
const start=new URLSearchParams(location.search);
if(start.get('board')==='amica')$('board').value='amica';
if(start.get('board')==='s3n16'){$('board').value='s3n16';$('mode').value=start.get('mode')==='pot'?'pot':'wifi'}
if(start.get('board')==='r4'&&start.get('mode')==='wifi'){$('board').value='r4';$('mode').value='wifi'}
config();append('就绪 · 请按所选程序的说明连接设备');render();setInterval(render,70);

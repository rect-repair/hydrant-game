import qr from 'qrcode-generator';

const $=id=>document.getElementById(id);
const url='http://192.168.4.1/';
function code(target,text) {
  const matrix=qr(0,'M');
  matrix.addData(text);
  matrix.make();
  $(target).innerHTML=matrix.createSvgTag(4,16);
}

// Provision just the reserved 12 bytes of the R4 raw application, after
// checking the template and before computing the bootloader block CRCs.
export function personalizeR4(files){
  const tag='HYDRANT:____________',image=files[0].data;
  if(files.length!==1||files[0].address!==0x4000||image.indexOf(tag)<0||
     image.indexOf(tag)!==image.lastIndexOf(tag))throw Error('无法找到唯一的 R4 热点密码区');
  const key=Array.from(crypto.getRandomValues(new Uint8Array(6)),b=>b.toString(16).padStart(2,'0')).join('');
  files[0].data=image.replace(tag,'HYDRANT:'+key);
}

let ssid='',lastRequest=-Infinity,key='',pending=false;
export function clearKey(){
  key='';lastRequest=-Infinity;
  $('joinCode').textContent='连接串口后显示';
  $('passcode').textContent='—';
}
export function phoneSetup(s3){
  clearKey();
  ssid=s3?'Hydrant-S3':'Hydrant-Light';
  $('wifiName').textContent=ssid;
  $('wifiTitle').textContent=s3?'ESP32-S3 · RGB':'UNO R4 · 点阵';
  $('wifiDesc').textContent=s3?'裸板只接一根 USB 数据线，优先用 UART 口。烧录结束后松开 BOOT，短按 RST，再点「连接串口」。':'只接 USB 数据线。烧录后等待约 10 秒，出现爱心后点「连接串口」。';
  $('wifiHelp').textContent=s3?'启动后短按 BOOT 可切换亮灭。手机上能看到按键次数。若次数变化但灯没亮，在手机页切换 GPIO48 / GPIO38。':'手机可选爱心、笑脸和全屏，亮度分五档。电源灯不受控制。';
  $('telemetry').textContent='等待板子回传';
  code('pageCode',url);
}
export function useKey(value) {
  if(typeof value!=='string'||!/^[a-f0-9]{12}$/.test(value))return false;
  key=value;
  $('passcode').textContent=key;
  code('joinCode','WIFI:T:WPA;S:'+ssid+';P:'+key+';;');
  return true;
}
export async function queryKey(port) {
  if(pending||key||performance.now()-lastRequest<1800)return;
  lastRequest=performance.now();pending=true;
  let writer;
  try{
    writer=port.writable.getWriter();
    await writer.write(new TextEncoder().encode('HYDRANT?\n'));
  }finally{pending=false;writer?.releaseLock()}
}
export function showReading(d,s3){
  if(d.wifi!=='ready')return false;
  if(!Number.isInteger(d.level)||d.level<0||d.level>(s3?100:4))return false;
  const name=s3?({R:'红',G:'绿',B:'蓝',W:'白'})[d.color]:({H:'爱心',S:'笑脸',F:'全屏'})[d.pattern];
  if(typeof name!=='string'||(s3&&(![38,48].includes(d.pin)||!Number.isInteger(d.taps))))return false;
  $('telemetry').textContent=name+' · '+d.level*(s3?1:25)+'%'+(s3?' · IO'+d.pin+' · BOOT '+d.taps+' 次'+(d.driver?'':' · 驱动异常'):'');
  return true;
}

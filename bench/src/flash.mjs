import {validateR4} from './r4.mjs';
import { ESPLoader, Transport } from 'esptool-js';
import SparkMD5 from 'spark-md5';
import {unzipSync} from 'fflate';

export const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));
function requireOk(ok,message='固件数据无效，请重新加载') { if(!ok) throw new Error(message); }

export async function importPack(file,board) {
  requireOk(file.size<4000000,'固件包过大');
  const bytes=new Uint8Array(await file.arrayBuffer());
  let data=bytes;
  if(bytes[0]===80 && bytes[1]===75) {
    const target=board+'.json';
    const files=unzipSync(bytes,{filter:e=>e.name===target && e.originalSize<4000000});
    data=files[target];
    requireOk(data,'压缩包中没有所选板型的固件');
  }
  const pack=JSON.parse(new TextDecoder().decode(data));
  const modes=board==='amica'?['pot']:board==='s3n16'?['wifi']:board==='r4'?['lights','pot','stick']:['pot','stick'];
  if(board==='s3n16'&&pack.images?.pot)modes.push('pot');
  if(board==='r4'&&pack.images?.wifi)modes.push('wifi');
  for(const mode of modes)await check(pack,board,mode);
  return pack;
}
export async function check(pack,board,mode) {
  requireOk(pack.board===board && /^[0-9a-f]{40}$/.test(pack.revision),'版本或板型不符');
  const n16=board==='s3n16',esp=board==='s3'||n16;
  const amica=board==='amica';
  if(amica)requireOk(mode==='pot'&&pack.fqbn==='esp8266:esp8266:nodemcuv2:eesz=4M2M','需要 NodeMCU 1.0 电位计固件');
  if(n16)requireOk(['pot','wifi'].includes(mode)&&pack.fqbn==='esp32:esp32:esp32s3:USBMode=hwcdc,CDCOnBoot=cdc,FlashMode=dio,FlashSize=16M,PartitionScheme=app3M_fat9M_16MB,PSRAM=disabled','需要 S3 N16R8 专用固件');
  if(mode==='wifi')requireOk(n16||board==='r4','此板型没有无线测试程序');
  const r4=board==='r4';
  if(r4)requireOk(pack.fqbn==='arduino:renesas_uno:unor4wifi','需要 UNO R4 WiFi 固件');
  const offsets=r4?[0x4000]:esp?[0,0x8000,0xe000,0x10000]:[0];
  const images=pack.images[mode];
  requireOk(Array.isArray(images)&&images.length===offsets.length,'当前固件包没有此测试程序，请恢复内置版本');
  return Promise.all(images.map(async (img,i)=>{
    const data=atob(img.data);
    requireOk(data.length>0 && img.offset===offsets[i] && img.offset+data.length<=(offsets[i+1]||0x150000));
    const bytes=Uint8Array.from(data,c=>c.charCodeAt(0));
    const digest=await crypto.subtle.digest('SHA-256',bytes);
    requireOk(Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')===img.sha256,'固件校验失败');
    if(esp && (i===0||i===3)) requireOk(bytes[0]===233&&bytes[12]===9&&bytes[13]===0,'固件与 ESP32-S3 不符');
    if(n16&&(i===0||i===3))requireOk(bytes[2]===2&&(bytes[3]>>4)===4,'固件不符合 16 MB DIO 配置');
    if(amica)requireOk(bytes.length>4096&&bytes.length<=0x100000&&bytes[0]===0xe9&&bytes[2]===2&&(bytes[3]>>4)===4&&bytes[4096]===0xe9,'需要 ESP8266 4 MB DIO 镜像');
    else if(r4)validateR4(bytes);
    else if(!esp) parseHex(data);
    return {address:img.offset,data};
  }));
}

// In esptool-js 0.5.7 a timed-out read can remain queued and consume
// the next SYNC reply. Reuse that same pending read on the next attempt.
export class AmicaTransport extends Transport {
  async connect(baud,options){
    await super.connect(baud,options);
    if(this.manual){
      await this.device.setSignals({dataTerminalReady:false,requestToSend:false});
      await this.manual();
    }
  }
  async *readLoop(timeout){
    if(!this.reader)return;
    this.pending??=this.reader.read().catch(error=>({error}));
    let id;
    const deadline=new Promise(resolve=>{id=setTimeout(()=>resolve(null),timeout)});
    let result;
    try{result=await Promise.race([this.pending,deadline])}
    finally{clearTimeout(id)}
    if(!result)return;
    this.pending=null;
    if(result.error)throw result.error;
    if(!result.done&&result.value)yield result.value;
  }
}

export async function writeEsp(port,files,progress,target,manual=null) {
  const amica=target==='amica',n16=target==='s3n16';
  const transport=amica?new AmicaTransport(port,false):new Transport(port,false);
  if(amica)transport.manual=manual;
  const loader=new ESPLoader({transport,baudrate:115200,romBaudrate:115200,
    terminal:{clean(){},write(){},writeLine(){}}});
  try {
    progress(1,'识别芯片');
    if(amica && manual)await loader.connect('no_reset',2,true);
    else await loader.detectChip();
    const name=amica?'ESP8266':'ESP32-S3';
    requireOk(loader.chip.CHIP_NAME===name,'芯片不是 '+name+'，已停止写入');
    if(amica)progress(1,'已识别 ESP8266，正在加载烧录工具');
    if(loader.chip.postConnect) await loader.chip.postConnect(loader);
    await loader.runStub();
    if(amica){
      progress(2,'检查 4 MB Flash');
      // esptool-js 0.5.7 marks absent ESP8266 DLEN registers with 0.
      // Its SPI helper expects null to select the combined USR1 register.
      if(loader.chip.SPI_MOSI_DLEN_OFFS===0)loader.chip.SPI_MOSI_DLEN_OFFS=null;
      requireOk(await loader.getFlashSize()===4096,'未识别为 4 MB Flash，已停止写入，请核对板型和串口');
    }
    if(n16){
      progress(2,'检查 16 MB Flash');
      requireOk(await loader.getFlashSize()===16384,'未识别为 16 MB Flash，已停止写入，请核对板型和串口');
    }
    const sizes=files.map(f=>f.data.length), total=sizes.reduce((a,b)=>a+b,0);
    await loader.writeFlash({
      fileArray:files,flashMode:'keep',flashSize:'keep',flashFreq:'keep',
      eraseAll:false,compress:true,
      calculateMD5Hash:data=>SparkMD5.hashBinary(data),
      reportProgress(i,written,length) {
        const n=sizes.slice(0,i).reduce((a,b)=>a+b,0)+sizes[i]*written/length;
        progress(3+Math.floor(95*n/total),'写入并校验 · '+(i+1)+' / '+files.length);
      }
    });
    try { await loader.after('hard_reset'); } catch { /* native USB may re-enumerate */ }
  } finally {
    try { if(transport.reader) transport.reader.releaseLock(); } catch {}
    try { if(port.readable || port.writable) await transport.disconnect(); } catch {}
  }
}

export function parseHex(hex) {
  const memory=new Uint8Array(32256).fill(255);
  let end=0,eof=false;
  for(const line of hex.trim().split(/\r?\n/)) {
    requireOk(!eof && /^:([\da-f]{2})+$/i.test(line));
    const row=line.slice(1).match(/../g).map(s=>parseInt(s,16));
    const [size,hi,lo,type]=row;
    requireOk(row.length===size+5 && (row.reduce((x,y)=>x+y,0)&255)===0);
    const addr=hi*256+lo;
    if(type===1 && size===0 && addr===0){eof=true;continue;}
    requireOk(type===0 && addr===end && addr+size<=memory.length,'Uno 固件地址超出应用区或不连续');
    memory.set(row.slice(4,-1),addr);
    end=addr+size;
  }
  requireOk(eof && end>0);
  return memory.slice(0,Math.ceil(end/128)*128);
}

// Uno R3 Optiboot, STK500v1. Never chip-erase or write the bootloader.
export async function writeUno(port,files,progress) {
  const binary=parseHex(files[0].data);
  await port.open({baudRate:115200});
  const reader=port.readable.getReader(),writer=port.writable.getWriter();
  let buf=[], stopped=false, error;
  const pump=(async()=>{try {
    while(!stopped){
      const {done,value}=await reader.read();
      if(done)break;
      if(buf.length<8192) buf.push(...value);
    }
  } catch(e){error=e;} })();
  async function command(payload,n=0,timeout=1100) {
    if(error)throw error;
    await writer.write(new Uint8Array([...payload,32]));
    const deadline=performance.now()+timeout;
    while(buf.length<n+2 && performance.now()<deadline && !error) await wait(3);
    const result=buf.splice(0,n+2);
    requireOk(result.length===n+2 && result[0]===20 && result[n+1]===16,'Uno 没有正确应答，请检查端口和板型');
    return result.slice(1,-1);
  }
  try {
    progress(1,'识别 ATmega328P');
    await port.setSignals({dataTerminalReady:false,requestToSend:false});
    await wait(80);
    await port.setSignals({dataTerminalReady:true,requestToSend:true});
    await wait(70);
    let ok=false;
    for(let i=0;i<8&&!ok;i++){
      buf=[];
      try {await command([0x30],0,105);ok=true;}catch{await wait(12);}
    }
    requireOk(ok,'未找到 Uno R3 引导程序，请确认端口，重试时轻按 RESET');
    await command([0x50]);
    requireOk((await command([0x75],3)).join(',')==='30,149,15','芯片不是 ATmega328P，已停止写入');
    for(let step=0;step<2;step++) {
      for(let off=0;off<binary.length;off+=128){
        const page=binary.subarray(off,off+128);
        await command([0x55,(off>>1)&255,off>>9]);
        if(!step)await command([0x64,0,128,70,...page]);
        else {
          const read=await command([0x74,0,128,70],128);
          requireOk(read.every((b,i)=>b===page[i]),'Uno 回读校验失败，请重试');
        }
        progress(3+Math.floor(47*(step+(off+128)/binary.length)),step?'回读校验':'写入程序');
      }
    }
    await command([0x51]);
  } finally {
    stopped=true;
    await reader.cancel().catch(()=>{});
    await pump;
    reader.releaseLock();writer.releaseLock();
    await port.close().catch(()=>{});
  }
}

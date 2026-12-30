// UNO R4 WiFi USB bridge -> Renesas RA4M1. Protocol and offsets from
// https://github.com/arduino/arduino-renesas-bootloader/blob/main/src/bossa.c
const wait = ms=>new Promise(resolve=>setTimeout(resolve,ms));
const hex=n=>n.toString(16).padStart(8,'0').toUpperCase();
export const filters=[0x1002,0x006d].map(usbProductId=>({usbVendorId:0x2341,usbProductId}));
export function isR4(port){
  const info=port.getInfo();
  return filters.some(f=>info.usbVendorId===f.usbVendorId && info.usbProductId===f.usbProductId);
}
export function validateR4(bytes){
  if(bytes.length<256 || bytes.length>0x3c000)throw Error('R4 程序大小不符');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
  const sp=view.getUint32(0,true),reset=view.getUint32(4,true);
  if(sp<=0x20000000||sp>0x20008000||sp%4||reset<0x4001||reset>=0x4000+bytes.length||!(reset&1))
    throw Error('R4 程序起始地址不符');
}
export function crc16(block){
  let crc=0;
  for(const b of block){
    crc^=b<<8;
    for(let i=0;i<8;i++)crc=((crc<<1)^((crc&0x8000)?0x1021:0))&65535;
  }
  return crc;
}
export async function writeR4(port,files,progress){
  if(!isR4(port)||files.length!==1||files[0].address!==0x4000)throw Error('请核对 UNO R4 WiFi 串口和固件');
  const bytes=Uint8Array.from(files[0].data,c=>c.charCodeAt(0));
  validateR4(bytes);
  progress(1,'启动 UNO R4 WiFi 引导程序');
  await port.open({baudRate:1200});
  try{await wait(550)}finally{await port.close()}
  await wait(400);
  await port.open({baudRate:230400,bufferSize:8192});
  let reader,writer,pump,buf='',failure;
  const decoder=new TextDecoder(),encoder=new TextEncoder();
  const send=s=>writer.write(encoder.encode(s));
  async function ask(cmd,ms=2500){
    buf='';await send(cmd);
    const end=performance.now()+ms;
    while(!buf.includes('\n\r')){
      if(failure)throw failure;
      if(performance.now()>end)throw Error('R4 等待应答超时（'+cmd[0]+'）。请快速按两次 RESET 后重新烧录');
      await wait(8);
    }
    return buf.split('\n\r')[0];
  }
  async function ack(cmd){
    if(await ask(cmd)!==cmd[0])throw Error('R4 引导程序应答异常（'+cmd[0]+'）');
  }
  try{
    writer=port.writable.getWriter();reader=port.readable.getReader();
    pump=(async()=>{
      try{
        while(true){
          const {done,value}=await reader.read();
          if(done){failure=Error('串口已断开');break}
          buf=(buf+decoder.decode(value)).slice(-2048);
        }
      }catch(e){failure=e}
    })();
    await wait(160);
    for(let i=0;i<3;i++){
      try{await ask('N#',600);break}catch(e){if(failure||i===2)throw e}
    }
    const v=await ask('V#');
    if(v!=='Arduino Bootloader (SAM-BA extended) 2.0 [Arduino:IKXYZ]')
      throw Error('无法确认 R4 引导程序版本，已停止');
    // Older official WiFi bootloaders advertise Z but do not implement it.
    // Probe before erase. Never silently ignore a failed block check.
    let verify=true;
    try{
      const probe=await ask('Z00000000,00000010#',700);
      if(!/^Z[0-9A-F]{8}#$/.test(probe))throw Error('R4 校验应答异常');
    }catch(e){
      if(failure||!e.message.includes('超时'))throw e;
      verify=false;
      if(await ask('V#')!==v)throw Error('R4 串口不同步');
    }
    await ack('X00000000#');
    // Y and Z use application-relative addresses. The loader adds 0x4000.
    // It erases two 1 KiB pages at each 2 KiB boundary.
    const size=2048;
    for(let off=0;off<bytes.length;off+=size){
      const block=new Uint8Array(size).fill(255);
      block.set(bytes.subarray(off,off+size));
      await send('S00000000,'+hex(size)+'#');
      await wait(20);
      for(let i=0;i<size;i+=256){
        await writer.write(block.subarray(i,i+256));
        await wait(12);
      }
      await wait(40);
      await ack('Y00000000,00000000#');
      await ack('Y'+hex(off)+','+hex(size)+'#');
      if(verify){
        const result=await ask('Z'+hex(off)+','+hex(size)+'#');
        if(result!=='Z'+hex(crc16(block))+'#')throw Error('R4 写入校验失败，请重新烧录（块 '+(off/size+1)+'）');
      }
      progress(Math.min(99,Math.floor((off+size)*98/bytes.length)+1),verify?'写入并校验 RA4M1':'写入 RA4M1');
    }
    await send('K#');await wait(300);
    progress(100,verify?'校验通过':'写入结束');
    return {verified:verify};
  }finally{
    if(reader){await reader.cancel().catch(()=>{});await pump;reader.releaseLock()}
    writer?.releaseLock();
    await port.close().catch(()=>{});
  }
}

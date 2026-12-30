import assert from 'node:assert/strict';
import {check,parseHex,writeUno} from './src/flash.mjs';
import {readFileSync} from 'fs';
const up=JSON.parse(readFileSync('dist/uno.json')),sp=JSON.parse(readFileSync('dist/s3.json'));
const files=await check(up,'uno','stick');
await assert.rejects(()=>check(up,'s3','stick'));
await assert.rejects(()=>check(sp,'uno','stick'));
sp.images.stick[0].sha256='test';
await assert.rejects(()=>check(sp,'s3','stick'));
function mock(ok=true){
 let send, memory=new Uint8Array(32256),addr=0;
 const readable=new ReadableStream({start(c){send=c}}),writable=new WritableStream({
 write(p){
 let data=[];
 switch(p[0]){
 case 0x75:data=[30,149,ok?15:16];break;
 case 0x55:addr=2*(p[1]+256*p[2]);break;
 case 0x64:memory.set(p.slice(4,-1),addr);break;
 case 0x74:data=memory.slice(addr,addr+128);break;
 }
 send.enqueue(new Uint8Array([20,...data,16]))
 }
 });
 return {readable,writable,memory,open(){},setSignals(){},async close(){}}
}
let board=mock(),bad=mock(false);
await writeUno(board,files,()=>{});
const a=parseHex(files[0].data);
assert.deepEqual(a,board.memory.slice(0,a.length));
await assert.rejects(()=>writeUno(bad,files,()=>{}));
assert(bad.memory.every(v=>v===0));
console.log('Uno STK simulation passed, chip mismatch and bad digest rejected')


import {writeR4,crc16} from './src/r4.mjs';
const pack=JSON.parse(readFileSync('dist/r4.json'));
const lights=await check(pack,'r4','lights');
for(const mode of ['stick','pot'])await check(pack,'r4',mode);
assert.equal(crc16(new TextEncoder().encode('123456789')),0x31c3);
function r4Port(verification){
  let rx,pending=0,ram,reset=false;
  const memory=[];
  const readable=new ReadableStream({start(c){rx=c}});
  const writable=new WritableStream({write(p){
    if(pending){ram.push(...p);pending-=p.length;assert(pending>=0);return}
    const cmd=new TextDecoder().decode(p),off=parseInt(cmd.slice(1,9),16),n=parseInt(cmd.slice(10,18),16);
    const reply=s=>rx.enqueue(new TextEncoder().encode(s+'\n\r'));
    switch(cmd[0]){
      case 'N':return reply('');
      case 'V':return reply('Arduino Bootloader (SAM-BA extended) 2.0 [Arduino:IKXYZ]');
      case 'X':return reply('X');
      case 'S':assert.equal(off,0);pending=n;ram=[];return;
      case 'Y':
        if(n){assert.equal(n,2048);assert.equal(n,ram.length);assert.equal(off,memory.length);memory.push(...ram)}
        return reply('Y');
      case 'Z':
        if(verification==='legacy')return;
        return reply('Z'+(verification==='broken'?0xffff:crc16(memory.slice(off,off+n))).toString(16).toUpperCase().padStart(8,'0')+'#');
      case 'K':reset=true;return;
      default:throw Error(cmd);
    }
  }});
  return {readable,writable,memory,get reset(){return reset},getInfo:()=>({usbVendorId:0x2341,usbProductId:0x1002}),async open(){},async close(){}};
}
await assert.rejects(()=>writeR4({getInfo:()=>({})},lights,()=>{}),/请核对/);
await Promise.all(['legacy','crc','broken'].map(async type=>{
  const port=r4Port(type),op=writeR4(port,lights,()=>{});
  if(type==='broken'){await assert.rejects(()=>op,/校验失败/);assert(!port.reset);return}
  assert.equal((await op).verified,type==='crc');
  assert(port.reset);
  assert.equal(Buffer.from(port.memory).subarray(0,lights[0].data.length).toString('latin1'),lights[0].data);
}));
console.log('UNO R4 WiFi matrix upload, legacy fallback, wrong port and CRC mismatch passed');

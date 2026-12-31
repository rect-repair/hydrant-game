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

import {personalizeR4,phoneSetup,showReading,useKey,queryKey,clearKey} from './src/phone.mjs';
import {importPack} from './src/flash.mjs';
const phone=JSON.parse(readFileSync('dist/s3n16.json'));
const image=await check(phone,'s3n16','wifi');
assert.deepEqual(image.map(f=>f.address),[0,32768,57344,65536]);
await importPack(new Blob([JSON.stringify(phone)]),'s3n16');
await assert.rejects(()=>check(phone,'s3','wifi'));
await assert.rejects(()=>check(phone,'s3n16','stick'));
await assert.rejects(()=>check(pack,'s3n16','wifi'));
const wifiR4=await check(pack,'r4','wifi'),original=wifiR4[0].data;
personalizeR4(wifiR4);
assert.equal(wifiR4[0].data.length,original.length);
assert.equal(wifiR4[0].data.replace(/HYDRANT:[0-9a-f]{12}/,'HYDRANT:____________'),original);
assert.throws(()=>personalizeR4(wifiR4));
let ui={},sent='';
globalThis.document={getElementById(id){return ui[id]??={}}};
phoneSetup(true);
assert.equal(ui.wifiName.textContent,'Hydrant-S3');
assert.match(ui.pageCode.innerHTML,/<svg/);
assert(showReading({wifi:'ready',driver:true,level:30,color:'B',pin:48,taps:0},true));
assert(!showReading({wifi:'ready',level:2,pattern:'H'},true));
await queryKey({writable:new WritableStream({write(b){sent=new TextDecoder().decode(b)}})});
assert.equal(sent,'HYDRANT?\n');
assert(!useKey('invalid'));
assert(useKey('012345abcdef'));
assert.match(ui.joinCode.innerHTML,/<svg/);
clearKey();
assert.equal(ui.passcode.textContent,'—');
phoneSetup(false);
assert(showReading({wifi:'ready',level:3,pattern:'H'},false));
assert.match(ui.telemetry.textContent,/75%/);
console.log('S3 N16R8 and R4 WiFi images, USB pairing, QR and status checks passed');

import {reading} from './src/pot.mjs';
const ap=JSON.parse(readFileSync('dist/amica.json'));
assert.deepEqual((await check(ap,'amica','pot')).map(p=>p.address),[0]);
await importPack(new Blob([JSON.stringify(ap)]),'amica');
await assert.rejects(()=>check(ap,'s3','pot'));
await assert.rejects(()=>check(ap,'amica','stick'));
await assert.rejects(()=>check(sp,'amica','pot'));
const forward={left:20,right:200,travel:270};
const backward={left:200,right:20,travel:300};
const data={pot:1,ang:110,dir:-1,cnt:0};
assert.deepEqual(reading(data,forward),{degrees:135,direction:-1,limit:false});
assert.deepEqual(reading(data,backward),{degrees:150,direction:1,limit:false});
assert.equal(reading({...data,dir:0,ang:200},forward).direction,0);
assert.equal(reading({...data,ang:0},forward).degrees,0);
assert.equal(reading({...data,ang:1023},backward).limit,true);
assert.equal(reading({...data,pot:0},forward),null);
assert.equal(reading(data,{...forward,left:185}),null);
console.log('Amica firmware, endpoints, reversal, motion, clamping and invalid samples passed');

import {AmicaTransport,writeEsp} from './src/flash.mjs';
function mockAmicaPort(){
  let rx;
  const steps=[];
  const port={steps,getInfo:()=>({usbVendorId:0x10c4,usbProductId:0xea60}),
    async open(){steps.push('open')},
    async setSignals(s){steps.push([s.dataTerminalReady,s.requestToSend])},
    async close(){steps.push('close')},
    readable:new ReadableStream({start(c){rx=c}}),
    receive(b){rx.enqueue(new Uint8Array(b))},
    writable:new WritableStream({write(p){
      const op=p[2];
      steps.push(op);
      // Return eight ROM SYNC packets, then report a different chip.
      const reply=[192,1,op,2,0,op===8?1:9,0,0,0,0,0,192];
      port.receive(Array(op===8?8:1).fill(reply).flat());
    }})
  };
  return port;
}
const retryPort=mockAmicaPort(),tr=new AmicaTransport(retryPort,false);
await tr.connect(115200);
assert.equal((await tr.newRead(1,5)).length,0);
retryPort.receive([79,75]);
assert.deepEqual([...await tr.newRead(2,100)],[79,75]);
tr.reader.releaseLock();await tr.disconnect();
const testPort=mockAmicaPort();
await assert.rejects(()=>writeEsp(testPort,[],()=>{},'amica',async()=>{
  testPort.steps.push('manual');
  testPort.receive([42]);
}),/芯片不是 ESP8266/);
assert.deepEqual(testPort.steps,['open',[false,false],'manual',8,10,'close']);
const cancelPort=mockAmicaPort();
await assert.rejects(()=>writeEsp(cancelPort,[],()=>{},'amica',async()=>{throw Error('cancelled')}),/cancelled/);
assert.deepEqual(cancelPort.steps,['open',[false,false],'close']);
console.log('Manual Amica reset, delayed RX, SYNC, wrong chip rejection, cancellation and port cleanup passed');

import {inputData,initPot,showPot,bootHoldMs} from './src/pot.mjs';
const s3PotImage=await check(phone,'s3n16','pot');
assert.deepEqual(s3PotImage.map(f=>f.address),[0,32768,57344,65536]);
assert.notEqual(s3PotImage[3].data,image[3].data);
assert(s3PotImage[3].data.includes('"ang2"')&&s3PotImage[3].data.includes('"dir2"'));
const dual={pot:1,cnt:0,ang:190,dir:1,ang2:790,dir2:-1};
assert.equal(inputData(dual,1).ang,190);
assert.equal(inputData(dual,2).ang,790);
assert.equal(inputData(dual,2).dir,-1);
assert.equal(inputData(dual,0),null);
assert.equal(inputData(data,1),null);
assert.equal(inputData({...dual,ang2:1024},2),null);
const prefs=new Map();
globalThis.localStorage={getItem:k=>prefs.get(k),setItem:(k,v)=>prefs.set(k,v),removeItem:k=>prefs.delete(k)};
for(const id of ['p1','p2','pNeedle','pBootRing'])ui[id]={setAttribute(){}};
initPot(false,1);
ui.pTravel.valueAsNumber=270;
assert.equal(ui.pBoot.hidden,false);
assert.equal(bootHoldMs(null,1,0),null);
let button={t:0,boot:0,holdMs:0};
for(let t=20;t<=1020;t+=20){
  button={t,boot:1,holdMs:bootHoldMs(button,1,t)};
  assert.equal(button.holdMs,t-20);
}
assert.equal(bootHoldMs(button,1,1040),1000);
assert.equal(bootHoldMs(button,0,1040),0);
assert.equal(bootHoldMs(button,1,1400),null);
assert.equal(bootHoldMs(button,undefined,1040),null);
showPot({...dual,...button,t:performance.now()},false);
assert.match(ui.pBootState.textContent,/已确认/);
showPot(dual,false);
assert.match(ui.pBootState.textContent,/核对固件/);
assert.equal(ui.pMotion.textContent,'向右转');
ui.pBegin.onclick();
showPot({...dual,ang:910},false);ui.pEnd.onclick();
ui.p2.onclick();showPot(dual,false);
assert.equal(ui.pCal.textContent,'待校准');
assert.equal(ui.pMotion.textContent,'向左转');
ui.pBegin.onclick();
showPot({...dual,ang2:70},false);ui.pEnd.onclick();
showPot({...dual,ang2:430},false);
assert.equal(ui.pAngle.textContent,'≈ 135.0°');
assert.equal(ui.pMotion.textContent,'向右转');
assert.equal(prefs.size,2);
ui.p1.onclick();showPot(dual,false);assert.equal(ui.pAngle.textContent,'≈ 0.0°');
showPot(dual,true);assert.equal(ui.pMotion.textContent,'信号中断');assert(ui.pBegin.disabled);
initPot(false,0);showPot(data,false);assert.equal(ui.pCal.textContent,'待校准');
assert.equal(ui.pRight.textContent,195);
assert.equal(ui.pBoot.hidden,true);
console.log('Dual S3 ADC selection, independent endpoints, reversal, stale data, Amica and image tests passed');

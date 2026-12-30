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


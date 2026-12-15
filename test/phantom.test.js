import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {createReader,recover,decodeStored,parsePackage,storedHash,GENESIS} from '../lib/phantom.js';
import {coreMemo,layout} from '../lib/ig3.js';
import {ECHO_MEMO} from '../lib/echo.js';
const owner='11111111111111111111111111111111',sig=i=>'A'.repeat(84)+'123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'[i];
async function fixture(data=Uint8Array.of(1,2,3),flags='n'){
 const p={hash:await storedHash(data),name:'x.bin',mime:'application/octet-stream',flags},refs=[],records=new Map();
 for(let i=0;i<layout(data.length).total;i++){const s=sig(i);records.set(s,{payer:owner,memo:coreMemo(p,data,i,refs)});refs.push(s)}
 return {data,records,manifest:refs.at(-1)};
}
function fetchFixture(f,{wrong=false,missing=false}={}){
 return async(url,options)=>{const q=JSON.parse(options.body);let result;
 if(q.method==='getGenesisHash')result=wrong&&url.includes('first')?'other':GENESIS;
 else if(q.method==='getSlot')result=100;
 else if(q.method==='getTransaction'){
 assert.equal(q.params[1].commitment,'finalized');const s=q.params[0],r=f.records.get(s);
 result=(!r||(missing&&url.includes('first')))?null:{slot:1,meta:{err:null},transaction:{signatures:[s],message:{accountKeys:[{signer:true,pubkey:r.payer}],instructions:[{programId:ECHO_MEMO,parsed:r.memo}]}}};
 }else throw Error('unexpected method');
 return {ok:true,json:async()=>({id:1,result})};
 };
}
test('PHANTOM reconstructs through independent RPC and exports verified package',async()=>{const f=await fixture();const r=await recover(createReader(['https://second.example'],{fetcher:fetchFixture(f)}),{manifest:f.manifest});assert.deepEqual(r.data,f.data);assert.equal(r.package.protocol,'IG3');assert.deepEqual(await decodeStored(r),f.data);assert.deepEqual(parsePackage(r.package),r.package);assert.equal(r.stats.records,3)});
test('PHANTOM rejects wrong genesis and falls back without using project API',async()=>{const f=await fixture();const reader=createReader(['https://first.example','https://second.example'],{fetcher:fetchFixture(f,{wrong:true})});assert.deepEqual((await recover(reader,{manifest:f.manifest})).data,f.data);assert.equal((await reader.probe())[0].ok,false)});
test('PHANTOM falls back on missing archived transactions',async()=>{const f=await fixture();const r=await recover(createReader(['https://first.example','https://second.example'],{fetcher:fetchFixture(f,{missing:true})}),{manifest:f.manifest});assert.deepEqual(r.data,f.data)});
test('PHANTOM rejects tampered package and unsafe RPC schemes',async()=>{const f=await fixture(),reader=createReader(['https://second.example'],{fetcher:fetchFixture(f)}),r=await recover(reader,{manifest:f.manifest});await assert.rejects(recover(reader,{memory:{...r.package,sha256:'0'.repeat(64)}}),/does not match/);assert.throws(()=>createReader(['http://example.com']));assert.throws(()=>createReader(['https://user:pw@example.com']));assert.throws(()=>parsePackage({...r.package,genesis:'wrong'}))});
test('PHANTOM decodes gzip and rejects oversized output',async()=>{const raw=Uint8Array.of(5,6,7),data=new Uint8Array(gzipSync(raw)),f=await fixture(data,'g'),r=await recover(createReader(['https://second.example'],{fetcher:fetchFixture(f)}),{manifest:f.manifest});assert.deepEqual(await decodeStored(r),raw);await assert.rejects(decodeStored({...r,rawLimit:2}),/limit/)});
test('PHANTOM decrypts authenticated payload locally and rejects incorrect key',async()=>{const salt=new Uint8Array(16),iv=new Uint8Array(12),raw=Uint8Array.of(1,2,3),pass='test-passphrase';const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey']),{name:'AES-GCM',length:256},false,['encrypt']);const encrypted=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,raw));const data=new Uint8Array(28+encrypted.length);data.set(salt);data.set(iv,16);data.set(encrypted,28);const r={data,hash:await storedHash(data),flags:'e',rawLimit:65536};assert.deepEqual(await decodeStored(r,pass),raw);await assert.rejects(decodeStored(r,'wrong'),/Decryption failed/)});
test('PHANTOM does not accept altered stored bytes',async()=>{const data=Uint8Array.of(1);await assert.rejects(decodeStored({data,hash:'0'.repeat(64),flags:'n',rawLimit:65536}),/changed/)});

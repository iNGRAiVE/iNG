// Recovery belongs to the reader, not to our servers. No wallet or write RPC is required.
import {recoverCore} from './ig3.js';
import {storedHash} from './ig2.js';
import {finalizedMemo,readHistory} from './echo.js';
import {readNexus,verifyProject} from './nexus.js';
import {signatureOK,ownerBytes} from './publication.js';
export const GENESIS='5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
export const SDK_VERSION='2.0.0';
export function createReader(endpoints,{fetcher=globalThis.fetch}={}){
 if(!Array.isArray(endpoints)||endpoints.length<1||endpoints.length>3)throw Error('Choose 1–3 HTTPS RPC endpoints');
 const urls=[...new Set(endpoints.map(s=>{const u=new URL(s);if(u.protocol!=='https:'||u.username||u.password||u.hash)throw Error('HTTPS RPC endpoint required');return u.href}))];
 const verified=new Map(),counts={requests:0,failed:0,records:0},cache=new Map();
 async function call(url,method,params=[]){
  counts.requests++;try{
   const r=await fetcher(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(12000),redirect:'error',credentials:'omit',referrerPolicy:'no-referrer'});
   if(!r.ok)throw Error('RPC HTTP failure');const j=await r.json();if(j.error||j.id!==1||!('result'in j))throw Error('RPC response failure');return j.result;
  }catch{counts.failed++;throw Error('RPC request failed')}
 }
 function verify(url){if(!verified.has(url))verified.set(url,call(url,'getGenesisHash').then(h=>{if(h!==GENESIS)throw Error('Wrong network');return true}).catch(e=>{verified.delete(url);throw e}));return verified.get(url)}
 async function probe(){return Promise.all(urls.map(async(url,i)=>{const start=performance.now();try{await verify(url);const slot=await call(url,'getSlot',[{commitment:'finalized'}]);if(!Number.isSafeInteger(slot)||slot<0)throw Error();return {provider:i+1,ok:true,slot,ms:Math.round(performance.now()-start)}}catch{return {provider:i+1,ok:false,ms:Math.round(performance.now()-start)}}}))}
 async function read(signature){
  if(!signatureOK(signature))throw Error('Invalid transaction reference');
  for(const url of urls){try{await verify(url);const tx=await call(url,'getTransaction',[signature,{encoding:'jsonParsed',commitment:'finalized',maxSupportedTransactionVersion:0}]);const r=finalizedMemo(tx,signature);ownerBytes(r.payer);counts.records++;return r}catch{}}
  throw Error('Finalized Memo unavailable from configured RPCs: '+signature);
 }
 function readMemo(signature){if(!cache.has(signature)){if(cache.size>=300)throw Error('Reader record budget exceeded');cache.set(signature,read(signature).catch(e=>{cache.delete(signature);throw e}))}return cache.get(signature)}
 return {readMemo,probe,stats:()=>({...counts})};
}
export function parsePackage(value){
 if(!value||value.format!=='iNGRAiVE-memory-v1'||value.genesis!==GENESIS||!signatureOK(value.manifest)||!['IG2','IG3'].includes(value.protocol)||!(/^[a-f0-9]{64}$/.test(value.sha256||'')))throw Error('Invalid memory package');
 ownerBytes(value.owner);
 for(const k of ['echo','nexus'])if(value[k]!==''&&!signatureOK(value[k]))throw Error('Invalid optional reference');
 return {format:value.format,genesis:GENESIS,manifest:value.manifest,protocol:value.protocol,sha256:value.sha256,owner:value.owner,echo:value.echo,nexus:value.nexus};
}
export async function recover(reader,{manifest,echo='',nexus='',memory=null}){
 if(memory){const p=parsePackage(memory);manifest=p.manifest;echo=p.echo;nexus=p.nexus;memory=p}
 if(!signatureOK(manifest))throw Error('Enter an IG2 or IG3 manifest signature');
 const start=performance.now(),r=await recoverCore(manifest,reader.readMemo);ownerBytes(r.payer);
 const pack=parsePackage({format:'iNGRAiVE-memory-v1',genesis:GENESIS,manifest,protocol:'IG'+r.version,sha256:r.hash,owner:r.payer,echo,nexus});
 if(memory&&JSON.stringify(pack)!==JSON.stringify(memory))throw Error('Memory package does not match recovered manifest');
 let history=null,project=null;
 if(echo){history=await readHistory(echo,reader.readMemo);if(history.owner!==r.payer||history.revisions[0].manifest!==manifest)throw Error('ECHO reference does not match recovered manifest')}
 if(nexus){project=await readNexus(nexus,reader.readMemo);if(project.kind!=='project'||project.manifest!==manifest||project.owner!==r.payer||(echo&&project.echo!==echo))throw Error('NEXUS reference does not match recovered manifest');await verifyProject(project,reader.readMemo)}
 return {...r,package:pack,history,project,elapsedMs:Math.round(performance.now()-start),stats:reader.stats()};
}
export async function decodeStored(r,passphrase=''){
 let data=r.data;
 if(await storedHash(data)!==r.hash)throw Error('Stored bytes changed');
 if(r.flags.includes('e')){
  if(!passphrase||data.length<44)throw Error('Passphrase required');
  const k=await crypto.subtle.deriveKey({name:'PBKDF2',salt:data.slice(0,16),iterations:600000,hash:'SHA-256'},await crypto.subtle.importKey('raw',new TextEncoder().encode(passphrase),'PBKDF2',false,['deriveKey']),{name:'AES-GCM',length:256},false,['decrypt']);
  try{data=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(16,28)},k,data.slice(28)))}catch{throw Error('Decryption failed')}
 }
 if(r.flags.includes('g')){
  const rd=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();let size=0;const chunks=[];
  try{while(true){const {done,value}=await rd.read();if(done)break;size+=value.length;if(size>r.rawLimit)throw Error('Decoded size exceeds limit');chunks.push(value)}}finally{await rd.cancel().catch(()=>{})}
  data=new Uint8Array(size);let i=0;for(const c of chunks){data.set(c,i);i+=c.length}
 }
 if(data.length>r.rawLimit)throw Error('Decoded size exceeds limit');return data;
}
export {storedHash};

import {createReader,decodeStored} from './phantom.js';
import {recoverLegacy,MIME,validateManifest,assemble} from './afterlife.js';
import {recoverCore} from './ig3.js';
import {sha} from './sovereign.js';
import {reference} from './recall.js';
export async function recallRecord(ref,{endpoint=process.env.SOLANA_RPC_URL,fetcher=globalThis.fetch,maxMs=35000}={}){
 reference(ref);if(!endpoint)throw Error('Archive RPC unavailable');const deadline=Date.now()+maxMs;
 const guarded=(url,o)=>{const left=deadline-Date.now();if(left<=0)throw Error('Recovery deadline');return fetcher(url,{...o,signal:AbortSignal.timeout(Math.min(left,10000))})};
 const reader=createReader([endpoint],{fetcher:guarded}),root=await reader.readMemo(ref),r=await recoverLegacy(ref,reader.readMemo);
 let data=r.data,scope='stored',protocol='IG'+r.version,name=r.name,flags=r.flags,mime=r.mime;
 if(r.mime===MIME&&r.flags==='n'){const m=validateManifest(JSON.parse(new TextDecoder().decode(r.data)));if(m.owner!==r.payer||m.segments.some(s=>s.ref===ref))throw Error('Invalid root provenance');data=await assemble(m,s=>recoverCore(s,createReader([endpoint],{fetcher:guarded}).readMemo));scope='application';protocol='IGA1';name=m.name;mime='text/html';flags='n'}
 const hash=await sha(data);if(scope==='stored'&&hash!==r.hash)throw Error('Digest mismatch');
 return {manifest:ref,owner:r.payer,sha256:hash,size:data.length,scope,protocol,name,flags,mime,slot:root.slot,data:Buffer.from(data).toString('base64')};
}
export const evidence=({data,...r})=>r;

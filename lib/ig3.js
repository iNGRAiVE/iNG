// Independent fragments and signed index pages make reconstruction parallelizable.
import {Buffer} from 'buffer';
import {IG2,reconstructStored,storedHash} from './ig2.js';
import {signatureOK} from './publication.js';
export const IG3=Object.freeze({rawLimit:65536,storedLimit:65580,chunkBytes:640,pageSize:8,parallel:6});
const b64=x=>Buffer.from(x).toString('base64');
function decode(s){if(typeof s!=='string')throw Error('Missing base64');const b=Buffer.from(s,'base64');if(b.toString('base64')!==s)throw Error('Non-canonical base64');return new Uint8Array(b)}
export function layout(size){
 if(!Number.isSafeInteger(size)||size<1||size>IG3.storedLimit)throw Error('Invalid stored size');
 const chunks=Math.ceil(size/IG3.chunkBytes),pages=Math.ceil(chunks/IG3.pageSize);
 return {chunks,pages,total:chunks+pages+1};
}
export function coreMemo(p,data,step,refs){
 const {chunks,pages,total}=layout(data.length);
 if(!Number.isInteger(step)||step<0||step>=total||refs.length!==step)throw Error('Invalid write step');
 if(step<chunks)return ['IG3C',step,b64(data.subarray(step*IG3.chunkBytes,(step+1)*IG3.chunkBytes))].join('|');
 if(step<chunks+pages){const i=step-chunks;return ['IG3I',i,i?refs[step-1]:'-',...refs.slice(i*IG3.pageSize,Math.min(chunks,(i+1)*IG3.pageSize))].join('|')}
 return ['IG3M',chunks,data.length,p.hash,refs[step-1],b64(p.name),b64(p.mime),p.flags].join('|');
}
export function parseCoreManifest(memo){
 const f=typeof memo==='string'?memo.split('|'):[],[tag,c,s,hash,last,n,m,flags]=f;
 if(tag!=='IG3M'||f.length!==8)throw Error('Not an IG3 manifest');
 const size=Number(s),{chunks,pages}=layout(size);
 if(s!==String(size)||c!==String(chunks)||!signatureOK(last)||!/^[a-f0-9]{64}$/.test(hash)||!['n','g','e','ge'].includes(flags))throw Error('Invalid IG3 manifest');
 const name=decode(n),mime=decode(m);if(name.length>96||mime.length>320)throw Error('Metadata exceeds bounds');
 const td=new TextDecoder('utf-8',{fatal:true});
 return {size,chunks,pages,hash,last,name:td.decode(name),mime:td.decode(mime),flags};
}
export async function recoverCore(ref,readMemo){
 if(!signatureOK(ref))throw Error('Invalid manifest signature');
 const root=await readMemo(ref);
 if(!root?.payer||typeof root.payer!=='string')throw Error('Missing manifest signer');
 if(root.memo?.startsWith('IG2M|'))return {...await reconstructStored(ref,s=>s===ref?root:readMemo(s)),version:2,rawLimit:IG2.rawLimit};
 const m=parseCoreManifest(root.memo),seen=new Set([ref]),refs=new Array(m.chunks),data=new Uint8Array(m.size);
 function unique(sig){if(!signatureOK(sig)||seen.has(sig))throw Error('Invalid or repeated reference');seen.add(sig)}
 async function record(sig){const r=await readMemo(sig);if(r?.payer!==root.payer||typeof r.memo!=='string')throw Error('Provenance mismatch');return r.memo.split('|')}
 let next=m.last;
 for(let i=m.pages-1;i>=0;i--){unique(next);const f=await record(next),count=Math.min(IG3.pageSize,m.chunks-i*IG3.pageSize);
  if(f[0]!=='IG3I'||f[1]!==String(i)||f.length!==3+count)throw Error('Invalid index page');
  for(let j=0;j<count;j++){unique(f[j+3]);refs[i*IG3.pageSize+j]=f[j+3]}next=f[2];
 }
 if(next!=='-')throw Error('Invalid index terminator');
 for(let start=0;start<refs.length;start+=IG3.parallel){
  const batch=await Promise.allSettled(refs.slice(start,start+IG3.parallel).map(async(sig,j)=>{
   const i=start+j,f=await record(sig);if(f.length!==3||f[0]!=='IG3C'||f[1]!==String(i))throw Error('Invalid fragment index');
   const b=decode(f[2]),offset=i*IG3.chunkBytes;if(b.length!==Math.min(IG3.chunkBytes,m.size-offset))throw Error('Invalid fragment length');data.set(b,offset);
  }));const failed=batch.find(x=>x.status==='rejected');if(failed)throw failed.reason;
 }
 if(await storedHash(data)!==m.hash)throw Error('Stored hash mismatch');
 return {data,hash:m.hash,payer:root.payer,name:m.name,mime:m.mime,flags:m.flags,version:3,rawLimit:IG3.rawLimit};
}

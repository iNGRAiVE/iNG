// ARTIFACT v1: public claims with locally computed evidence digests. No title or authenticity oracle.
export const SCHEMA='ingraive/artifact-v1', DRAFT='ig-artifact-draft-v1', MAX=16384;
export const categories=['watch','art','collectible','jewellery','document','other'];
export const roles=['photograph','certificate','receipt','condition','history','other'];
const hex=(s,n)=>typeof s==='string'&&s.length===n&&/^[a-f0-9]+$/.test(s);
const clean=(s,n)=>typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=n&&!/[\x00-\x1f\x7f]/.test(s);
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
export async function digest(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')}
export function validatePassport(p){
 if(!exact(p,['schema','id','category','title','statement','evidence'])||p.schema!==SCHEMA||!hex(p.id,32)||!categories.includes(p.category)||!clean(p.title,80)||!clean(p.statement,600)||!Array.isArray(p.evidence)||p.evidence.length<1||p.evidence.length>8)throw Error('Invalid ARTIFACT passport');
 const seen=new Set();
 for(const e of p.evidence){if(!exact(e,['role','sha256','bytes'])||!roles.includes(e.role)||!hex(e.sha256,64)||!Number.isSafeInteger(e.bytes)||e.bytes<1||e.bytes>16777216||seen.has(e.sha256))throw Error('Invalid or duplicate evidence');seen.add(e.sha256)}
 return p;
}
export function parsePassport(s){if(typeof s!=='string'||new TextEncoder().encode(s).length>MAX)throw Error('Passport exceeds size limit');return validatePassport(JSON.parse(s))}
export function passportJSON(p){return JSON.stringify(validatePassport(p),null,2)}
export function newId(){return Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('')}
export async function hashEvidence(file,role){if(!roles.includes(role)||!file||file.size<1||file.size>16777216)throw Error('Choose evidence between 1 byte and 16 MiB');return {role,sha256:await digest(await file.arrayBuffer()),bytes:file.size}}
export async function matchEvidence(p,file){const e=await hashEvidence(file,'other');return validatePassport(p).evidence.filter(x=>x.sha256===e.sha256&&x.bytes===e.bytes)}
export async function decodeRecord(r,ref){
 if(r?.verified!==true||r.signature!==ref||![2,3].includes(r.version)||!['n','g'].includes(r.flags)||typeof r.data!=='string'||r.data.length>90000||!hex(r.hash,64)||typeof r.owner!=='string'||! /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(r.owner))throw Error('Not a supported public finalized engraving. For encrypted records, recover with PHANTOM.');
 const data=Uint8Array.from(atob(r.data),c=>c.charCodeAt(0));
 if(await digest(data)!==r.hash||data.length!==r.storedBytes)throw Error('Stored bytes do not match manifest');
 let bytes=data;
 if(r.flags==='g'){const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();const parts=[];let n=0;try{while(true){const v=await reader.read();if(v.done)break;n+=v.value.length;if(n>MAX)throw Error('Passport exceeds size limit');parts.push(v.value)}}finally{await reader.cancel().catch(()=>{})}bytes=new Uint8Array(await new Blob(parts).arrayBuffer())}
 return parsePassport(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}

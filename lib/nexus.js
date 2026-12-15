// The directory is replaceable. The creator's signed metadata is not.
import {Buffer} from 'buffer';
import {signatureOK,ownerOK,ownerBytes} from './publication.js';
import {parseRevision,readManifest} from './echo.js';
export const NEXUS_TAG='IGN1';
export const NEXUS_SCAN=100;
export const NEXUS_COLLECTION_LIMIT=6;
export const nexusCategories=['website','game','app','art','media','source','artifact'];
const bytes=s=>Buffer.byteLength(s,'utf8');
function field(s,max,required=false){
 if(typeof s!=='string'||s!==s.trim()||bytes(s)>max||(required&&!s)||/[\x00-\x1f\x7f]/.test(s))throw Error('Invalid or oversized text');
 return s;
}
function reference(s){if(!signatureOK(s))throw Error('Invalid transaction reference');return s}
export function canonicalRecord(p){
 if(!p||typeof p!=='object')throw Error('Invalid NEXUS record');
 switch(p.kind){
  case 'profile':return {kind:p.kind,name:field(p.name,48,true),bio:field(p.bio,200)};
  case 'project':
   if(!nexusCategories.includes(p.category))throw Error('Invalid project category');
   return {kind:p.kind,name:field(p.name,64,true),description:field(p.description,200),category:p.category,manifest:reference(p.manifest),echo:p.echo===''?'':reference(p.echo)};
  case 'collection':
   if(!Array.isArray(p.projects)||p.projects.length<1||p.projects.length>NEXUS_COLLECTION_LIMIT||new Set(p.projects).size!==p.projects.length)throw Error('Choose 1–6 unique project records');
   return {kind:p.kind,name:field(p.name,48,true),description:field(p.description,96),projects:p.projects.map(reference)};
  default:throw Error('Unknown NEXUS record type');
 }
}
export function nexusMemo(p){
 const memo=NEXUS_TAG+'|'+Buffer.from(JSON.stringify(canonicalRecord(p)),'utf8').toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 if(bytes(memo)>900)throw Error('Record exceeds 900-byte Memo limit; shorten the description or collection');
 return memo;
}
export function parseNexus(memo){
 if(typeof memo!=='string'||!memo.startsWith(NEXUS_TAG+'|')||bytes(memo)>900)throw Error('Invalid NEXUS memo');
 let p;try{p=JSON.parse(Buffer.from(memo.slice(5).replace(/-/g,'+').replace(/_/g,'/'),'base64').toString('utf8'))}catch{throw Error('Invalid NEXUS encoding')}
 if(nexusMemo(p)!==memo)throw Error('Noncanonical NEXUS memo');
 return canonicalRecord(p);
}
export async function readNexus(signature,readMemo,expectedOwner){
 reference(signature);const r=await readMemo(signature);
 if(!ownerOK(r?.payer)||!Number.isSafeInteger(r.slot)||r.slot<0||(expectedOwner&&r.payer!==expectedOwner))throw Error('NEXUS signer or slot mismatch');
 ownerBytes(r.payer);
 return {...parseNexus(r.memo),signature,owner:r.payer,slot:r.slot};
}
export async function verifyProject(project,readMemo){
 if(project.kind!=='project')throw Error('Not a project');
 const m=await readManifest(project.manifest,readMemo,project.owner);
 if(!Number.isSafeInteger(m.slot)||m.slot<0||m.slot>project.slot)throw Error('Manifest must precede project');
 if(project.echo){
  const r=await readMemo(project.echo);
  if(r?.payer!==project.owner||!Number.isSafeInteger(r.slot)||r.slot<m.slot||r.slot>project.slot||parseRevision(r.memo).manifest!==project.manifest)throw Error('ECHO head does not match project manifest and signer');
 }
 return m;
}
export async function verifyCollection(record,readMemo){
 if(record.kind!=='collection')throw Error('Not a collection');
 return Promise.all(record.projects.map(async ref=>{
  const p=await readNexus(ref,readMemo);
  if(p.kind!=='project'||p.slot>record.slot)throw Error('Collection reference must be an earlier project');
  return p;
 }));
}
export function filterRecords(records,{q='',category=''}={}){
 const query=String(q).trim().toLowerCase().slice(0,100);
 return records.filter(r=>(!category||r.category===category)&&(!query||[r.name,r.description,r.owner,r.signature,r.manifest].some(v=>typeof v==='string'&&v.toLowerCase().includes(query))));
}
export function scanCandidates(rows){
 if(!Array.isArray(rows))throw Error('Invalid wallet history');
 return rows.slice(0,NEXUS_SCAN).filter(r=>r&&r.err===null&&signatureOK(r.signature)&&typeof r.memo==='string'&&/^(?:\[\d+\] )?IGN1\|/.test(r.memo)).slice(0,20).map(r=>r.signature);
}

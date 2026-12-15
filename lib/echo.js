// ECHO records are immutable pointers, not replacements. The wallet owns its own lineage.
import {signatureOK,ownerOK} from './publication.js';
import {parseManifest} from './ig2.js';
import {parseCoreManifest} from './ig3.js';
export const ECHO_LIMIT=32;
export const ECHO_TAG='IGE1';
export const ECHO_MEMO='MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';
export function revisionMemo(previous,manifest,label){
  if((previous!=='-'&&!signatureOK(previous))||!signatureOK(manifest)||previous===manifest||typeof label!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/.test(label))throw Error('Invalid revision fields');
  return [ECHO_TAG,previous,manifest,label].join('|');
}
export function parseRevision(memo){
  const f=typeof memo==='string'?memo.split('|'):[];
  if(f.length!==4||f[0]!==ECHO_TAG||revisionMemo(f[1],f[2],f[3])!==memo)throw Error('Invalid ECHO record');
  return {previous:f[1],manifest:f[2],label:f[3]};
}
export function finalizedMemo(tx,signature){
  const m=tx?.transaction?.message,payer=m?.accountKeys?.[0],memos=m?.instructions?.filter(i=>i.programId===ECHO_MEMO);
  if(!signatureOK(signature)||!tx?.meta||tx.meta.err!==null||!payer?.signer||!ownerOK(payer.pubkey)||tx.transaction.signatures?.[0]!==signature||memos?.length!==1||typeof memos[0].parsed!=='string'||!Number.isSafeInteger(tx.slot)||tx.slot<0)throw Error('Finalized Memo unavailable');
  return {payer:payer.pubkey,memo:memos[0].parsed,slot:tx.slot};
}
export async function readManifest(reference,readMemo,owner){
  if(!signatureOK(reference))throw Error('Invalid manifest signature');
  const record=await readMemo(reference);
  if(!ownerOK(record?.payer)||(owner&&record.payer!==owner))throw Error('Manifest wallet mismatch');
  const version=record.memo?.startsWith('IG2M|')?2:3;
  const m=version===2?parseManifest(record.memo):parseCoreManifest(record.memo);
  return {...m,version,payer:record.payer,slot:record.slot};
}
export async function readHistory(head,readMemo){
  if(!signatureOK(head))throw Error('Invalid ECHO signature');
  const revisions=[],seen=new Set(),manifests=new Set();let next=head,owner,upper=Infinity;
  while(next!=='-'){
    if(revisions.length>=ECHO_LIMIT)throw Error('History exceeds 32-revision limit');
    if(!signatureOK(next)||seen.has(next))throw Error('Invalid or cyclic revision link');
    seen.add(next);const r=await readMemo(next);
    if(!ownerOK(r?.payer)||!Number.isSafeInteger(r.slot)||r.slot<0||r.slot>upper||(owner&&r.payer!==owner))throw Error('Revision provenance mismatch');
    owner=r.payer;upper=r.slot;
    const v=parseRevision(r.memo);
    if(manifests.has(v.manifest)||seen.has(v.manifest))throw Error('Repeated manifest');
    manifests.add(v.manifest);
    const m=await readManifest(v.manifest,readMemo,owner);
    if(!Number.isSafeInteger(m.slot)||m.slot<0||m.slot>r.slot)throw Error('Manifest must precede revision');
    revisions.push({...v,signature:next,owner,slot:r.slot,metadata:m});next=v.previous;
  }
  return {head,root:revisions.at(-1).signature,owner,revisions};
}
export function checkAppend(history,manifest,owner){
  if(!signatureOK(manifest)||!ownerOK(owner))throw Error('Invalid manifest or wallet');
  if(!history)return;
  if(history.owner!==owner)throw Error('Use the original author wallet');
  if(history.revisions.length>=ECHO_LIMIT)throw Error('Revision limit reached');
  if(history.revisions.some(r=>r.manifest===manifest))throw Error('Manifest already in this lineage');
}

import {createPublicKey,verify,createHash} from 'node:crypto';
import {PublicKey,VersionedTransaction,TransactionMessage,ComputeBudgetProgram} from '@solana/web3.js';
import {getAssociatedTokenAddressSync,TOKEN_PROGRAM_ID,decodeTransferCheckedInstruction} from '@solana/spl-token';
import {FACILITATOR,facilitatorKind,matches} from './x402.js';
import {USDC,paymentMemo} from './sovereign.js';
const MEMO='MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',LIGHTHOUSE='L2TExMFKdjpN9kozasaurPirfHy9P8sbXoAN1qA3S95';
const ensure=(ok,reason)=>{if(!ok)throw Error(reason)};
export async function facilitator(path,body){const r=await fetch(FACILITATOR+path,{method:body?'POST':'GET',...(body?{headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(path==='/settle'?35000:7500),redirect:'error'});const j=await r.json();if(!r.ok)throw Error('Facilitator rejected '+path);return j}
export async function getFeePayer(){const k=facilitatorKind(await facilitator('/supported'));ensure(k,'No exact Solana mainnet x402 v2 support');return new PublicKey(k.extra.feePayer).toBase58()}
export async function x402Status(){try{return {available:true,facilitator:FACILITATOR,network:'solana-mainnet',version:2,feePayer:await getFeePayer()}}catch{return {available:false,facilitator:FACILITATOR,network:'solana-mainnet',version:2,reason:'No verified fee-payer advertisement'}}}
export function validatePayload(payload,order,accepted){
 ensure(matches(payload,order,accepted),'Payment requirements mismatch');
 const raw=Buffer.from(payload.payload.transaction,'base64');ensure(raw.length<=1232&&raw.length>0,'Transaction size');
 const tx=VersionedTransaction.deserialize(raw);
 ensure(tx.version===0&&!tx.message.addressTableLookups.length,'Expected v0 transaction without lookup tables');
 const m=TransactionMessage.decompile(tx.message),buyer=new PublicKey(order.buyer),mint=new PublicKey(USDC),fee=new PublicKey(accepted.extra.feePayer),seller=new PublicKey(order.seller);
 ensure(m.payerKey.equals(fee)&&!buyer.equals(fee)&&tx.message.header.numRequiredSignatures===2&&tx.message.staticAccountKeys[1].equals(buyer),'Unexpected signer or fee payer');
 ensure(tx.signatures[0].every(b=>b===0),'Facilitator signature must be absent');
 const der=Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),buyer.toBuffer()]);
 ensure(verify(null,Buffer.from(tx.message.serialize()),createPublicKey({key:der,format:'der',type:'spki'}),Buffer.from(tx.signatures[1])),'Buyer signature invalid');
 const ix=m.instructions;ensure(ix.length>=4&&ix.length<=6&&ix.every(i=>!i.keys.some(k=>k.pubkey.equals(fee))&&!i.programId.equals(fee)),'Fee payer isolation or instruction count');
 ensure(ix[0].programId.equals(ComputeBudgetProgram.programId)&&ix[0].data.length===5&&ix[0].data[0]===2&&ix[0].data.readUInt32LE(1)<=100000&&ix[0].data.readUInt32LE(1)>0,'Invalid compute limit');
 ensure(ix[1].programId.equals(ComputeBudgetProgram.programId)&&ix[1].data.length===9&&ix[1].data[0]===3&&ix[1].data.readBigUInt64LE(1)<=100000n,'Invalid compute price');
 const transfer=decodeTransferCheckedInstruction(ix[2],TOKEN_PROGRAM_ID),k=transfer.keys,d=transfer.data;
 ensure(k.owner.pubkey.equals(buyer)&&k.owner.isSigner&&k.source.pubkey.equals(getAssociatedTokenAddressSync(mint,buyer))&&k.destination.pubkey.equals(getAssociatedTokenAddressSync(mint,seller))&&k.mint.pubkey.equals(mint)&&d.amount===BigInt(order.price)&&d.decimals===6,'Unexpected USDC transfer');
 ensure(ix.slice(3).every(i=>[MEMO,LIGHTHOUSE].includes(i.programId.toBase58()))&&ix.filter(i=>i.programId.toBase58()===MEMO).length===1&&ix.some(i=>i.programId.toBase58()===MEMO&&i.data.toString('utf8')===paymentMemo(order.id)),'Order-specific memo required');
 return {hash:createHash('sha256').update(tx.message.serialize()).digest('hex')};
}
export function encodeHeader(obj){return Buffer.from(JSON.stringify(obj),'utf8').toString('base64')}
export function decodeHeader(s){ensure(typeof s==='string'&&s.length<=10000,'Invalid payment signature header');return JSON.parse(Buffer.from(s,'base64').toString('utf8'))}

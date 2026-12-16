import {PublicKey,TransactionInstruction,SystemProgram} from '@solana/web3.js';
import {getAssociatedTokenAddressSync,TOKEN_PROGRAM_ID,createAssociatedTokenAccountIdempotentInstruction,createTransferCheckedInstruction} from '@solana/spl-token';
import {Buffer} from 'buffer';
import {USDC} from './sovereign.js';
const mint=new PublicKey(USDC),seed=Buffer.from('policy-v1'),MAX=1000000000n;
const check=(ok,why)=>{if(!ok)throw Error(why)};
const u64=n=>{const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b};
const key=k=>new PublicKey(k);
export function policyAddress(program,owner,nonce){return PublicKey.findProgramAddressSync([seed,key(owner).toBuffer(),u64(nonce)],key(program))[0]}
export function decodePolicy(data){data=Buffer.from(data);check(data.length===145&&data.subarray(0,8).toString()==='IGPOL001'&&data[144]<=1,'Invalid policy account');const pk=i=>new PublicKey(data.subarray(i,i+32)).toBase58(),n=i=>data.readBigUInt64LE(i).toString();return {owner:pk(8),agent:pk(40),merchant:pk(72),nonce:n(104),cap:n(112),per:n(120),spent:n(128),expiry:n(136),revoked:!!data[144]}}
export function units(s){check(typeof s==='string'&&/^[1-9]\d{0,9}$/.test(s)&&BigInt(s)<=MAX,'Amount must be 1–1,000,000,000 USDC base units');return BigInt(s)}
const meta=(pubkey,isSigner=false,isWritable=false)=>({pubkey,isSigner,isWritable});
export function createPolicy(program,owner,agent,merchant,nonce,cap,per,expiry){program=key(program);owner=key(owner);agent=key(agent);merchant=key(merchant);cap=units(cap);per=units(per);const now=Math.floor(Date.now()/1000);check(per<=cap&&Number.isSafeInteger(expiry)&&expiry>now&&expiry<=now+30*86400&&!merchant.equals(owner),'Invalid cap, counterparty or expiry');const policy=policyAddress(program,owner,nonce);const vault=getAssociatedTokenAddressSync(mint,policy,true);return {policy,vault,instructions:[new TransactionInstruction({programId:program,keys:[meta(owner,true,true),meta(policy,false,true),meta(SystemProgram.programId)],data:Buffer.concat([Buffer.from([0]),u64(nonce),agent.toBuffer(),merchant.toBuffer(),u64(cap),u64(per),u64(expiry)])}),createAssociatedTokenAccountIdempotentInstruction(owner,vault,policy,mint)]}}
export function policyAction(program,signer,policy,decoded,op,value){program=key(program);signer=key(signer);policy=key(policy);check(policy.equals(policyAddress(program,decoded.owner,decoded.nonce)),'Policy PDA mismatch');const owner=key(decoded.owner),merchant=key(decoded.merchant),agent=key(decoded.agent),vault=getAssociatedTokenAddressSync(mint,policy,true);
 if(op==='revoke'){check(signer.equals(owner),'Owner signature required');return [new TransactionInstruction({programId:program,keys:[meta(signer,true),meta(policy,false,true)],data:Buffer.from([3])})]}
 const amount=units(value);
 if(op==='fund'){check(signer.equals(owner)&&!decoded.revoked,'Active owner policy required');return [createAssociatedTokenAccountIdempotentInstruction(signer,vault,policy,mint),createTransferCheckedInstruction(getAssociatedTokenAddressSync(mint,signer),mint,vault,signer,amount,6)]}
 const spend=op==='spend';check(spend||op==='withdraw','Invalid policy action');check(spend?signer.equals(agent):signer.equals(owner),'Required signer not connected');if(spend)check(!decoded.revoked&&BigInt(decoded.expiry)>BigInt(Math.floor(Date.now()/1000))&&amount<=BigInt(decoded.per)&&amount+BigInt(decoded.spent)<=BigInt(decoded.cap),'Policy limit or expiry');const recipient=spend?merchant:owner,dst=getAssociatedTokenAddressSync(mint,recipient);
 return [createAssociatedTokenAccountIdempotentInstruction(signer,dst,recipient,mint),new TransactionInstruction({programId:program,keys:[meta(signer,true),meta(policy,false,true),meta(vault,false,true),meta(mint),meta(dst,false,true),meta(TOKEN_PROGRAM_ID)],data:Buffer.concat([Buffer.from([spend?1:2]),u64(amount)])})]
}

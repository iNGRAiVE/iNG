import {PublicKey} from '@solana/web3.js';
import {createHash} from 'node:crypto';
const safeURL=s=>{try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash?u.href.replace(/\/$/,''):null}catch{return null}};
const key=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)?s:null;
export function computeStatus(env=process.env){
 const a=safeURL(env.INGRAIVE_MPC_A_URL),b=safeURL(env.INGRAIVE_MPC_B_URL),ka=key(env.INGRAIVE_MPC_A_PUBKEY),kb=key(env.INGRAIVE_MPC_B_PUBKEY),tee=safeURL(env.INGRAIVE_TEE_URL),verifier=safeURL(env.INGRAIVE_TEE_VERIFIER_URL),vk=key(env.INGRAIVE_TEE_VERIFIER_PUBKEY),measurement=key(env.INGRAIVE_TEE_MEASUREMENT);
 const mpc=!!(a&&b&&new URL(a).origin!==new URL(b).origin&&ka&&kb&&ka!==kb),attested=!!(tee&&verifier&&new URL(tee).origin!==new URL(verifier).origin&&vk&&measurement);
 return {mpc:{configured:mpc,...(mpc?{workers:[{url:a,key:ka},{url:b,key:kb}]}:{reason:'Two independent HTTPS workers and distinct Ed25519 public keys required.'}),scope:'2-party additive secret-sharing; integer sum and mean; non-colluding honest workers'},tee:{configured:attested,...(attested?{url:tee,verifier,key:vk,measurement}:{reason:'Confidential worker and independent quote verifier with pinned public key and measurement required.'}),scope:'Encrypted numeric input; release only after fresh verifier-signed hardware evidence'}};
}
const LOADER='BPFLoaderUpgradeab1e11111111111111111111111';
export async function policyStatus(connection,env=process.env){
 const id=env.INGRAIVE_POLICY_PROGRAM_ID,hash=key(env.INGRAIVE_POLICY_PROGRAMDATA_SHA256);
 if(!id||!hash)return {configured:false,verified:false,reason:'Mainnet deployment and reviewed program-data digest required.'};
 try{const program=new PublicKey(id),account=await connection.getAccountInfo(program,'finalized');if(!account?.executable||account.owner.toBase58()!==LOADER||account.data.length!==36||account.data.readUInt32LE(0)!==2)throw Error('Not an executable upgradeable loader program');
 const pd=new PublicKey(account.data.subarray(4,36)),data=await connection.getAccountInfo(pd,'finalized');if(!data||data.owner.toBase58()!==LOADER||data.data.length<45||data.data.readUInt32LE(0)!==3)throw Error('Missing program data');
 const actual=createHash('sha256').update(data.data.subarray(45)).digest('hex');if(actual!==hash)throw Error('Program data does not match reviewed digest');
 if(data.data[12]!==0)throw Error('Program upgrade authority must be disabled before vault activation');
 return {configured:true,verified:true,program:program.toBase58(),programData:pd.toBase58(),digest:actual,network:'solana-mainnet',immutable:true};
 }catch{return {configured:true,verified:false,reason:'Mainnet program, digest, or immutable deployment verification failed.'}}
}

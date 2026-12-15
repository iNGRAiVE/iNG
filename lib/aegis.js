import {PublicKey,TransactionInstruction,SystemProgram} from '@solana/web3.js';
import {Buffer} from 'buffer';
import {sha256} from '@noble/hashes/sha256';
import {hmac} from '@noble/hashes/hmac';
import {MAINNET} from './genesis.js';
export const PROGRAM='6P39VXXxxRHoCX7eJCKC5Tkaf4SUxdJDAeJvzykA8q7Z';
export const LOADER='BPFLoaderUpgradeab1e11111111111111111111111';
export const HASH='ea77606ff137ef8eebe205c8387597eee488c582b7e6cbe40d8b2ac4ff8f8651';
export const LENGTH=284344, AUTHORITY='BDg7o8vGzTsqWmshDnxa97CAJyJmg6ZmwMmv4cxxSrvi';
export const TOKEN='TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', ATA='ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL';
const pk=x=>new PublicKey(x), hex=x=>Buffer.from(x).toString('hex'), b=x=>Buffer.from(x);
const hash=(...p)=>Buffer.from(sha256(Buffer.concat(p.map(b))));
const u32=x=>{const a=Buffer.alloc(4);a.writeUInt32BE(x);return a};
const u64=x=>{const a=Buffer.alloc(8);a.writeBigUInt64LE(BigInt(x));return a};
const domain=b('quantek.network/proof/v1'); // frozen wire domain; never rename deployed protocol bytes
export const disc=x=>hash(b(x)).subarray(0,8);
export const ata=(owner,mint)=>PublicKey.findProgramAddressSync([pk(owner).toBuffer(),pk(TOKEN).toBuffer(),pk(mint).toBuffer()],pk(ATA))[0];
export const derive=(mint,creator)=>{const [vault,bump]=PublicKey.findProgramAddressSync([b('qli-pq-vault'),pk(mint).toBuffer(),pk(creator).toBuffer()],pk(PROGRAM));return {vault,bump,escrow:ata(vault,mint),destination:ata(creator,mint)}};
export function fingerprint(program,pd,genesis){
 if(genesis!==MAINNET||!program?.executable||!program.owner.equals(pk(LOADER))||program.data.length!==36||program.data.readUInt32LE(0)!==2)throw Error('Unexpected program account');
 const address=pk(program.data.subarray(4,36)),canonical=PublicKey.findProgramAddressSync([pk(PROGRAM).toBuffer()],pk(LOADER))[0];
 if(!address.equals(canonical)||!pd||pd.executable||!pd.owner.equals(pk(LOADER))||pd.data.length<45+LENGTH||pd.data.readUInt32LE(0)!==3||![0,1].includes(pd.data[12]))throw Error('Invalid ProgramData');
 const authority=pd.data[12]===1?pk(pd.data.subarray(13,45)).toBase58():null,payload=pd.data.subarray(45),sha=hex(hash(payload.subarray(0,LENGTH))),paddingZero=payload.subarray(LENGTH).every(x=>x===0);
 return {program:PROGRAM,programData:address.toBase58(),deploymentSlot:pd.data.readBigUInt64LE(4).toString(),authority,artifactSha256:sha,artifactLength:LENGTH,paddingZero,bytecodeMatches:sha===HASH&&paddingZero&&authority===AUTHORITY,upgradeable:authority!==null};
}
export function decodeVault(data,address){
 data=b(data);if(data.length!==311||!data.subarray(0,8).equals(disc('account:PqVault'))||data[8]!==1)throw Error('Unsupported vault layout');
 let o=10;const key=()=>{const s=pk(data.subarray(o,o+32)).toBase58();o+=32;return s};const creator=key(),mint=key(),decimals=data[o++],escrow=key(),destination=key(),destinationOwner=key(),root=hex(data.subarray(o,o+=32)),publicSeed=hex(data.subarray(o,o+=32)),genesis=key(),nonce=data.readBigUInt64LE(o).toString();o+=8;const epoch=data.readUInt32LE(o);o+=4;const bitmap=data.subarray(o,o+32),consumed=Array.from({length:256},(_,i)=>i).filter(i=>bitmap[i>>3]&(1<<(i%8)));
 const v=derive(mint,creator);
 if(genesis!==MAINNET||data[9]!==v.bump||!v.vault.equals(pk(address))||!v.escrow.equals(pk(escrow))||!ata(destinationOwner,mint).equals(pk(destination))||!consumed.includes(0)||/^0+$/.test(root)||/^0+$/.test(publicSeed))throw Error('Vault binding mismatch');
 return {creator,mint,decimals,escrow,destination,destinationOwner,root,publicSeed,genesis,nonce,epoch,consumed,remainingLeaves:256-consumed.length};
}
function step(seed,leaf,i,j,c){return hash(domain,seed,u32(leaf),b([i,j]),c)}
function leafHash(seed,leaf,pks){return hash(domain,b('leaf'),seed,u32(leaf),pks)}
function nodeHash(seed,level,parent,l,r){return hash(domain,b('node'),seed,b([level]),u32(parent),l,r)}
function digits(d){const a=[];for(const x of d)a.push(x>>4,x&15);let c=a.reduce((s,x)=>s+15-x,0);return [...a,(c>>8)&15,(c>>4)&15,c&15]}
export function proofRoot(seed,digest,proof){seed=b(seed);digest=b(digest);proof=b(proof);if(seed.length!==32||digest.length!==32||proof.length!==2404)throw Error('Bad proof length');const leaf=proof.readUInt32LE(0);if(leaf>=256)throw Error('Bad leaf');const ds=digits(digest),tops=[];for(let i=0;i<67;i++){let c=proof.subarray(4+i*32,36+i*32);for(let j=ds[i];j<15;j++)c=step(seed,leaf,i,j,c);tops.push(c)}let node=leafHash(seed,leaf,Buffer.concat(tops)),idx=leaf;for(let l=0;l<8;l++){const sibling=proof.subarray(2148+l*32,2180+l*32);node=idx&1?nodeHash(seed,l,idx>>1,sibling,node):nodeHash(seed,l,idx>>1,node,sibling);idx>>=1}return {leaf,root:hex(node)}}
const secret=(master,leaf,i)=>Buffer.from(hmac(sha256,master,Buffer.concat([b('ingraive/aegis/key/v1'),u32(leaf),b([i])])));
export function deriveMaster(master,creator,mint){master=b(master);if(master.length!==32)throw Error('Seed must be 32 bytes');return Buffer.from(hmac(sha256,master,Buffer.concat([b('ingraive/aegis/context/v1'),pk(PROGRAM).toBuffer(),pk(MAINNET).toBuffer(),pk(creator).toBuffer(),pk(mint).toBuffer()])))}
export function makeTree(master){master=b(master);if(master.length!==32)throw Error('Seed must be 32 bytes');const seed=Buffer.from(hmac(sha256,master,b('ingraive/aegis/public/v1')));const leaves=[];for(let leaf=0;leaf<256;leaf++){const tops=[];for(let i=0;i<67;i++){let c=secret(master,leaf,i);for(let j=0;j<15;j++)c=step(seed,leaf,i,j,c);tops.push(c)}leaves.push(leafHash(seed,leaf,Buffer.concat(tops)))}const levels=[leaves];for(let l=0;l<8;l++){const a=levels[l],n=[];for(let i=0;i<a.length;i+=2)n.push(nodeHash(seed,l,i>>1,a[i],a[i+1]));levels.push(n)}return {seed,levels,root:hex(levels[8][0])}}
export function possessionDigest(creator,mint,root,seed){return hash(b('ingraive/aegis/possession/v1'),pk(PROGRAM).toBuffer(),pk(MAINNET).toBuffer(),pk(creator).toBuffer(),pk(mint).toBuffer(),b(root),b(seed))}
export function possessionProof(master,tree,creator,mint){const leaf=0,ds=digits(possessionDigest(creator,mint,Buffer.from(tree.root,'hex'),tree.seed)),parts=[Buffer.alloc(4)];for(let i=0;i<67;i++){let c=secret(master,leaf,i);for(let j=0;j<ds[i];j++)c=step(tree.seed,leaf,i,j,c);parts.push(c)}for(let l=0;l<8;l++)parts.push(tree.levels[l][1]);return Buffer.concat(parts)}
export function verifyPossession(creator,mint,root,seed,proof){if(root.length!==32||seed.length!==32||root.every(x=>!x)||seed.every(x=>!x))throw Error('Invalid public commitment');const v=proofRoot(seed,possessionDigest(creator,mint,root,seed),proof);if(v.leaf!==0||v.root!==hex(root))throw Error('Possession proof mismatch');return true}
export function createVaultIx({creator,mint,root,seed,minOut}){const {vault,escrow}=derive(mint,creator);if(BigInt(minOut)<=0n)throw Error('Positive minimum required');return new TransactionInstruction({programId:pk(PROGRAM),keys:[{pubkey:pk(creator),isSigner:true,isWritable:true},{pubkey:pk(mint),isSigner:false,isWritable:false},{pubkey:vault,isSigner:false,isWritable:true},{pubkey:escrow,isSigner:false,isWritable:false},{pubkey:pk(TOKEN),isSigner:false,isWritable:false},{pubkey:SystemProgram.programId,isSigner:false,isWritable:false}],data:Buffer.concat([disc('global:create_vault'),root,seed,pk(creator).toBuffer(),u64(minOut)])})}

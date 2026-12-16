import {bytes,text,seal,open,fingerprint,validatePublic,signProof,verifyProof,digest} from './privacy-sdk.js';
import {schnorr} from '@noble/curves/secp256k1';
import {sha256} from '@noble/hashes/sha256';
export const ZERO_VERSION='2.0.0-rc.1';
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
const unhex=s=>Uint8Array.from(s.match(/../g)||[],x=>parseInt(x,16));
const isHex=(v,n)=>typeof v==='string'&&v.length===n&&/^[a-f0-9]+$/.test(v);
const address=v=>typeof v==='string'&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v);
export function normalizeMandate(m){if(!m||!address(m.owner)||!isHex(m.agent,64)||!isHex(m.nonce,64)||!Number.isSafeInteger(m.expires)||!Array.isArray(m.targets)||m.targets.length>10||!m.targets.every(address)||!Array.isArray(m.scopes)||!m.scopes.length||m.scopes.some(x=>!['slot','balance'].includes(x)))throw Error('Invalid mandate');return {version:1,owner:m.owner,agent:m.agent,nonce:m.nonce,expires:m.expires,scopes:[...new Set(m.scopes)].sort(),targets:[...new Set(m.targets)].sort()}}
export function mandateMessage(m){return 'iNGRAiVE ZERO WORLD / READ-ONLY MANDATE v1\n'+JSON.stringify(normalizeMandate(m))+'\nNo wallet spending, delegation or transaction authorization.'}
export function allows(m,op,target,now=Date.now()){try{m=normalizeMandate(m);return m.expires>now&&m.scopes.includes(op)&&(op==='slot'?!target:op==='balance'&&m.targets.includes(target))}catch{return false}}
export function actionMessage(id,op,target,nonce){if(!isHex(nonce,64)||!isHex(id,64)||!['slot','balance'].includes(op))throw Error('Invalid action');return 'iNGRAiVE ZERO WORLD / ACTION v1\n'+JSON.stringify([id,op,target||'',nonce])}
export async function agentManifest(identity,m){const p=validatePublic(identity.public),mandate=normalizeMandate(m);if(await fingerprint(p)!==mandate.agent)throw Error('Agent identity mismatch');return {public:p,mandate,proof:signProof(mandateMessage(mandate),identity)}}
export async function checkManifest(a){try{return await fingerprint(a.public)===normalizeMandate(a.mandate).agent&&verifyProof(mandateMessage(a.mandate),a.proof,a.public)}catch{return false}}
export async function privateRecord(identity,value){return seal(bytes(JSON.stringify(value)),identity.public,identity)}
export async function readRecord(identity,e){return JSON.parse(text(await open(e,identity,identity.public)))}
export async function commitment(envelope){return digest(bytes(JSON.stringify([envelope.suite,envelope.recipient,envelope.sender,envelope.kem,envelope.iv,envelope.ciphertext,envelope.signature])))}
const proofMessage=(challenge,context)=>sha256(bytes(JSON.stringify(['iNGRAiVE ZERO / BIP340 possession v1',challenge,context])));
export function createPossessionProof(challenge,context=''){if(!isHex(challenge,64)||typeof context!=='string'||context.length>256)throw Error('Provide a 32-byte hex verifier challenge');const secret=schnorr.utils.randomPrivateKey();try{return {scheme:'BIP340-Schnorr-possession-v1',challenge,context,publicKey:hex(schnorr.getPublicKey(secret)),proof:hex(schnorr.sign(proofMessage(challenge,context),secret))}}finally{secret.fill(0)}}
export function verifyPossessionProof(p,challenge,context=''){try{return p?.scheme==='BIP340-Schnorr-possession-v1'&&isHex(challenge,64)&&p.challenge===challenge&&p.context===context&&isHex(p.publicKey,64)&&isHex(p.proof,128)&&schnorr.verify(unhex(p.proof),proofMessage(challenge,context),unhex(p.publicKey))}catch{return false}}
export function compareObservations(a,b){if(!a||!b||a.network!=='solana-mainnet'||b.network!=='solana-mainnet'||a.target!==b.target||a.operation!==b.operation)return null;if(b.operation==='balance')return {deltaLamports:(BigInt(b.lamports)-BigInt(a.lamports)).toString(),from:a.observedAt,to:b.observedAt};if(b.operation==='slot')return {deltaSlots:b.slot-a.slot,from:a.observedAt,to:b.observedAt};return null}

import {createHash,createPublicKey,verify,randomBytes} from 'node:crypto';
import {PublicKey} from '@solana/web3.js';
import {changes} from './sentinel.js';
export const hash=s=>createHash('sha256').update(s).digest('hex');
export const random=()=>randomBytes(32).toString('hex');
export function loginMessage(wallet,nonce,origin){return 'iNGRAiVE_ MNEMOSYNE sign-in\nOrigin: '+origin+'\nWallet: '+wallet+'\nNonce: '+nonce+'\nPurpose: Access your private history, orders, agent credentials and encrypted checkpoints. No transaction or spending authorization.'}
export function validSignature(wallet,message,signature){
 try{if(typeof signature!=='string'||!/^[0-9a-f]{128}$/i.test(signature))return false;const raw=new PublicKey(wallet).toBytes();const key=createPublicKey({key:Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),Buffer.from(raw)]),format:'der',type:'spki'});return verify(null,Buffer.from(message),key,Buffer.from(signature,'hex'))}catch{return false}
}
export function comparison(previous,current,mode){
 if(!previous||!current)return [];
 if(mode==='token')return changes(previous,current);
 const out=[];const add=(label,a,b,unit)=>{if(a!==null&&a!==undefined&&b!==null&&b!==undefined&&a!==b)out.push({label,previous:a,current:b,unit})};
 if(mode==='wallet'&&previous.wallet===current.wallet){add('Wallet SOL balance',previous.balanceLamports,current.balanceLamports,'lamports');const old=new Set((previous.events||[]).map(x=>x.signature));const newS=(current.events||[]).filter(x=>!old.has(x.signature));if(newS.length)out.push({label:'Signatures absent from previous bounded window',current:newS.map(x=>x.signature),unit:'signatures'})}
 if(mode==='custody'&&previous.vault&&previous.vault===current.vault){add('Escrow balance',previous.escrowBaseUnits,current.escrowBaseUnits,'base units');add('Remaining signing leaves',previous.remainingLeaves,current.remainingLeaves,'leaves')}
 return out
}

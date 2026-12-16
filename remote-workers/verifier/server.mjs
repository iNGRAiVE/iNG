import {createPrivateKey,createPublicKey,sign} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import http from 'node:http';
import dcap from '@phala/dcap-qvl';
import {canonical} from '../../lib/sovereign.js';
import {quoteMeasurement,verifyBinding} from './measurement.mjs';
const {getCollateralAndVerify}=dcap;
const review=process.argv[2]==='--measure-reviewed-quote';
if(review){const quote=await readFile(process.argv[3]);const {measurement,fields}=quoteMeasurement(await getCollateralAndVerify(quote));console.log(JSON.stringify({measurement,fields,warning:'Quote identity must be independently checked against reviewed image and verified expected measurements before pinning.'},null,2));process.exit(0)}
const origin=process.env.ALLOWED_ORIGIN||'https://www.ingraive.tech',measurement=process.env.REVIEWED_TDX_MEASUREMENT;
if(!/^[a-f0-9]{64}$/.test(measurement||''))throw Error('Reviewed TDX measurement required');
const signer=createPrivateKey(process.env.VERIFIER_SIGNING_KEY_PEM);if(signer.asymmetricKeyType!=='ed25519')throw Error('Ed25519 key required');console.log('Verifier raw public key',createPublicKey(signer).export({type:'spki',format:'der'}).subarray(-32).toString('hex'));
let active=0;const counters=new Map();
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');if(req.headers.origin===origin){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type');res.setHeader('Vary','Origin')}
 if(req.method==='OPTIONS'){res.writeHead(204).end();return}
 if(req.method!=='POST'||req.url!=='/verify'){res.writeHead(405).end();return}
 const now=Date.now(),ip=req.socket.remoteAddress,prev=counters.get(ip);for(const [k,v] of counters)if(v.expiry<now)counters.delete(k);
 if(active>=10||(prev&&prev.expiry>now&&prev.n>=20)){res.writeHead(429).end();return}
 counters.set(ip,{expiry:prev&&prev.expiry>now?prev.expiry:now+60000,n:prev&&prev.expiry>now?prev.n+1:1});active++;
 try{let len=0,parts=[];for await(const part of req){len+=part.length;if(len>400000)throw Error('Large request');parts.push(part)}
 const b=JSON.parse(Buffer.concat(parts));if(b.measurement!==measurement||typeof b.quote!=='string'||!/^([a-fA-F0-9]{2}){100,65536}$/.test(b.quote))throw Error('Invalid quote or unapproved measurement');
 const result=await getCollateralAndVerify(Buffer.from(b.quote,'hex')),parsed=quoteMeasurement(result);verifyBinding(parsed,b.challenge,b.publicKey,measurement);
 const body={challenge:b.challenge,publicKey:b.publicKey,measurement,verified:true,expiresAt:Date.now()+90000};
 res.end(JSON.stringify({...body,signature:sign(null,Buffer.from(canonical(body)),signer).toString('hex')}));
 }catch{res.writeHead(422).end(JSON.stringify({error:'DCAP verification, TCB status, or measured identity rejected'}))}finally{active--}
});
server.requestTimeout=20000;server.listen(Number(process.env.PORT||8080),'0.0.0.0');

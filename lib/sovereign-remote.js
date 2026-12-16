import {canonical,hex,te,td,stats,nonce} from './sovereign.js';
const FIELD=2305843009213693951n;
const mod=x=>(x%FIELD+FIELD)%FIELD;
const fromHex=x=>Uint8Array.from(x.match(/../g)||[],n=>parseInt(n,16));
const requireIt=(x,m)=>{if(!x)throw Error(m)};
const b64=a=>{const b=new Uint8Array(a);let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s)};
const un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function post(url,path,b){const r=await fetch(url+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b),signal:AbortSignal.timeout(20000),credentials:'omit',redirect:'error'});if(!r.ok)throw Error('Remote endpoint rejected request');return r.json()}
async function signed(publicKey,body,signature){try{return await crypto.subtle.verify('Ed25519',await crypto.subtle.importKey('raw',fromHex(publicKey),'Ed25519',false,['verify']),fromHex(signature),te.encode(canonical(body)))}catch{return false}}
export function splitIntegers(value){const items=value.trim().split(/[\s,;]+/);requireIt(value.trim()&&items.length<=1000&&items.every(x=>/^-?\d{1,10}$/.test(x)&&Math.abs(Number(x))<=1e9),'MPC accepts 1–1,000 integers between ±1 billion');const a=[],b=[];for(const item of items){let r;do{r=crypto.getRandomValues(new BigUint64Array(1))[0]&((1n<<61n)-1n)}while(r===FIELD);a.push(String(r));b.push(String(mod(BigInt(item)-r)))}return {a,b,count:items.length}}
export async function runMpc(config,input){requireIt(config.configured&&config.workers.length===2,'MPC workers not configured');const {a,b,count}=splitIntegers(input),job=nonce();const rs=await Promise.all([a,b].map((shares,i)=>post(config.workers[i].url,'/sum',{job,shares})));
 for(let i=0;i<2;i++){const {signature,...body}=rs[i];requireIt(body.job===job&&body.count===count&&typeof body.shareSum==='string'&&/^\d{1,19}$/.test(body.shareSum)&&BigInt(body.shareSum)<FIELD&&await signed(config.workers[i].key,body,signature),'MPC result signature or binding failed')}
 let sum=mod(BigInt(rs[0].shareSum)+BigInt(rs[1].shareSum));if(sum>FIELD/2n)sum-=FIELD;requireIt(sum>=-1000000000000n&&sum<=1000000000000n,'MPC result outside input bounds');
 return {result:{count,sum:Number(sum),mean:Number(sum)/count},evidence:{job,workers:rs,scope:'Signed share sums; confidentiality assumes non-collusion, not malicious-proof computation.'}}
}
export async function runTee(config,input){
 requireIt(config.configured,'TEE worker and quote verifier not configured');stats(input);
 const challenge=nonce(),att=await post(config.url,'/attest',{challenge});
 requireIt(att.challenge===challenge&&typeof att.publicKey==='string'&&typeof att.quote==='string'&&att.quote.length<=300000,'Invalid attestation envelope');
 const verification=await post(config.verifier,'/verify',{challenge,quote:att.quote,publicKey:att.publicKey,measurement:config.measurement,eventLog:att.eventLog});
 const {signature,...body}=verification;
 requireIt(body.challenge===challenge&&body.publicKey===att.publicKey&&body.measurement===config.measurement&&body.verified===true&&Number.isSafeInteger(body.expiresAt)&&body.expiresAt>Date.now()&&body.expiresAt<Date.now()+300000&&await signed(config.key,body,signature),'Fresh hardware attestation rejected; no input sent');
 const peer=await crypto.subtle.importKey('raw',un64(att.publicKey),{name:'ECDH',namedCurve:'P-256'},false,[]),local=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']),shared=await crypto.subtle.deriveBits({name:'ECDH',public:peer},local.privateKey,256),material=await crypto.subtle.importKey('raw',shared,'HKDF',false,['deriveKey']),aes=await crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:fromHex(challenge),info:te.encode('iNGRAiVE/TEE/v1')},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 const iv=crypto.getRandomValues(new Uint8Array(12)),key=b64(await crypto.subtle.exportKey('raw',local.publicKey)),aad=te.encode(challenge+':request'),ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},aes,te.encode(input));
 const response=await post(config.url,'/compute',{challenge,publicKey:key,iv:b64(iv),ciphertext:b64(ciphertext)});
 requireIt(response.challenge===challenge&&un64(response.iv).length===12,'Incorrect TEE response');
 const result=JSON.parse(td.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(response.iv),additionalData:te.encode(challenge+':response')},aes,un64(response.ciphertext))));
 requireIt(result&&Number.isSafeInteger(result.count)&&Number.isFinite(result.sum),'Invalid compute output');
 return {result,evidence:{attestation:verification,scope:'Verifier-signed measurement and fresh key binding; verifier trust required.'}}
}

import {PublicKey} from '@solana/web3.js';
import {neon} from '@neondatabase/serverless';
import {mainnet,snapshot} from './terminal.js';
import aegis from './aegis.js';
import {address,OFFICIAL} from '../lib/terminal.js';
import {ownerDelta,accountDelta,changes} from '../lib/sentinel.js';
export const config={maxDuration:60};
const pk=x=>new PublicKey(x),sql=()=>neon(process.env.INGRAIVE_ARCHIVE_DATABASE_URL),query=(q,p)=>sql().query(q,p);
const safe=async f=>{try{return await f()}catch{return null}};
async function custody(mint,creator){
 let code=200,result;const res={setHeader(){},status(n){code=n;return this},json(d){result=d;return this}};
 await aegis({method:'GET',query:creator?{mint,creator}:{}},res);
 if(code!==200||!result)return null;
 const {program,programData,bytecodeMatches,authority,upgradeable,deploymentSlot,artifactSha256,found,vault,escrow,escrowBaseUnits,remainingLeaves,nonce,checkedAt,mainnetWithdrawalVerified}=result;
 return {program,programData,bytecodeMatches,authority,upgradeable,deploymentSlot,artifactSha256,found:found??null,vault,escrow,escrowBaseUnits,remainingLeaves,nonce,checkedAt,mainnetWithdrawalVerified};
}
async function scan(mint){
 const c=await mainnet(),a=await snapshot(mint),creator=a.curve?.found?a.curve.creator:null;
 const [slot,hold,v]=await Promise.all([c.getSlot('finalized'),creator?safe(()=>c.getParsedTokenAccountsByOwner(pk(creator),{mint:pk(mint)},'finalized')):null,safe(()=>custody(mint,creator))]);
 const balance=hold?hold.value.reduce((n,x)=>n+BigInt(x.account.data.parsed.info.tokenAmount.amount),0n).toString():null;
 const targets=[...(creator?[['creator',creator]]:[]),...(a.curve?.found?[['pool',a.curve.pool]]:[]),...(v?.found&&v.bytecodeMatches?[['escrow',v.escrow]]:[])];
 const windows=await Promise.all(targets.map(async ([kind,key])=>({kind,key,rows:await safe(()=>c.getSignaturesForAddress(pk(key),{limit:8},'finalized'))})));
 const signatures=[...new Map(windows.flatMap(w=>(w.rows||[]).map(r=>[r.signature,r]))).values()].sort((x,y)=>y.slot-x.slot).slice(0,12);
 const events=[];for(let i=0;i<signatures.length;i+=4){await Promise.all(signatures.slice(i,i+4).map(async r=>{const tx=await safe(()=>c.getParsedTransaction(r.signature,{commitment:'finalized',maxSupportedTransactionVersion:0}));const scopes=windows.filter(w=>w.rows?.some(x=>x.signature===r.signature)).map(w=>w.kind);const creatorChange=creator&&tx?ownerDelta(tx,mint,creator):null,escrowChange=v?.found&&v.bytecodeMatches&&tx?accountDelta(tx,mint,v.escrow):null;events.push({signature:r.signature,slot:r.slot,time:r.blockTime,failed:!!r.err,scopes,decoded:!!tx,creatorChange,escrowChange})}))}
 events.sort((x,y)=>y.slot-x.slot);
 return {...a,slot,observedAt:new Date().toISOString(),creator:creator?{address:creator,balance,accountCount:hold?.value.length??null}:null,custody:v,events,coverage:windows.map(w=>({kind:w.kind,address:w.key,signatures:w.rows?.length??null})),scope:'Finalized account reads and bounded signature scan (up to 8 per address, 12 decoded total). Balance changes are not necessarily sales or withdrawals; top accounts are not unique owners. No safety rating.'};
}
export default async function handler(req,res){res.setHeader('Cache-Control','no-store');if(req.method!=='GET')return res.status(405).json({error:'GET required'});try{
 const mint=address(req.query.mint||OFFICIAL),op=req.query.op||'scan';if(!['scan','history'].includes(op))return res.status(404).json({error:'Unknown operation'});
 let history=null;try{history=await query('SELECT observed_at,data FROM sentinel_observations WHERE mint=$1 ORDER BY observed_at DESC LIMIT 20',[mint])}catch{}
 if(op==='history')return history===null?res.status(503).json({error:'History unavailable'}):res.json({mint,history:history.map(x=>({observedAt:x.observed_at,slot:x.data.slot,market:x.data.market,curve:x.data.curve,topAccountShare:x.data.topAccountShare,creator:x.data.creator,custody:x.data.custody})),scope:'Stored on-demand observations, not continuous event coverage'});
 const latest=history?.[0],recent=latest&&Date.now()-Date.parse(latest.observed_at)<60000;
 if(recent)return res.json({...latest.data,network:'solana-mainnet',cached:true,persisted:true,changes:changes(history?.[1]?.data,latest.data)});
 const data=await scan(mint);let persisted=false;
 if(process.env.VERCEL_ENV==='production')try{const b=Math.floor(Date.now()/60000);await query('INSERT INTO sentinel_observations(mint,bucket,data) VALUES($1,$2,$3::jsonb) ON CONFLICT(mint,bucket) DO NOTHING',[mint,b,JSON.stringify(data)]);persisted=true}catch{}
 return res.json({...data,network:'solana-mainnet',cached:false,persisted,changes:changes(latest?.data,data)});
 }catch(e){return res.status(422).json({error:String(e?.message||'Scan unavailable').replace(/https?:\/\/\S+/g,'[redacted]').replace(/postgres(?:ql)?:\S+/g,'[redacted]').slice(0,180)})}}

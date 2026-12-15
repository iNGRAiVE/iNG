import {Connection,PublicKey,Keypair,Transaction} from '@solana/web3.js';
import {Buffer} from 'buffer';
import {MAINNET,DBC,ORIGIN_DRAFT,validateLaunch,base58,sameBytes} from './lib/genesis.js';
import {signatureOK} from './lib/publication.js';
import {decodeRecord} from './lib/artifact.js';
const $=id=>document.getElementById(id),out=(id,s)=>$(id).textContent=s;
const conn=new Connection(location.origin+'/api/rpc',{commitment:'confirmed',wsEndpoint:'wss://api.mainnet-beta.solana.com'});
const JOURNAL='ig-genesis-journal-v1';let wallet,payer,plan,prepared,receipt,busy=false,healthy=false;
const key=id=>new PublicKey(id).toBase58();
const programs=new Set([DBC,'11111111111111111111111111111111','TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA','ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL','ComputeBudget111111111111111111111111111111','metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s','TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb']);
function journal(){try{return JSON.parse(localStorage.getItem(JOURNAL)||'[]')}catch{return []}}
function save(entry){const j=journal();const i=j.findIndex(x=>x.signature===entry.signature);if(i>=0)j[i]=entry;else j.push(entry);localStorage.setItem(JOURNAL,JSON.stringify(j.slice(-30)));out('journal',JSON.stringify(j.slice(-30),null,2))}
out('journal',JSON.stringify(journal(),null,2));
async function json(url,opts={}){const r=await fetch(url,{...opts,cache:'no-store',signal:AbortSignal.timeout(65000)}),d=await r.json();if(!r.ok)throw Error(d.error||'Request failed');return d}
async function net(){if(await conn.getGenesisHash()!==MAINNET)throw Error('Wrong network');if(!wallet?.publicKey?.equals(payer))throw Error('Connected wallet changed')}
function lock(){for(const k of ['config','signConfig','pool','signPool'])$(k).disabled=true}
function run(id,area,fn){$(id).onclick=async()=>{if(busy)return;busy=true;try{await fn()}catch(e){out(area,String(e.message||e))}finally{busy=false}}}
json('/api/genesis').then(d=>{healthy=d.mainnet===true&&d.program===DBC;out('health',healthy?'MAINNET / DBC PROGRAM REACHABLE':'NETWORK UNAVAILABLE')}).catch(e=>out('health','MAINNET CHECK FAILED: '+e.message));
run('connect','wallet',async()=>{if(plan)throw Error('Complete or leave current launch before switching wallet');wallet=window.phantom?.solana;if(!wallet?.isPhantom)throw Error('Open with Phantom installed');const r=await wallet.connect();payer=new PublicKey(r.publicKey);await net();out('wallet',payer.toBase58()+' / MAINNET')});
async function reference(s,artifact){if(!s)return null;if(!signatureOK(s))throw Error('Invalid manifest signature');const r=await json('/api/reconstruct?signature='+encodeURIComponent(s));if(!r.verified||r.owner!==payer.toBase58()||r.signature!==s)throw Error('Manifest must be finalized and authored by the connected wallet');if(artifact)await decodeRecord(r,s);return {manifest:s,sha256:r.hash}}
$('form').onsubmit=async e=>{e.preventDefault();if(busy||plan)return;busy=true;try{if(!healthy||!payer)throw Error('Mainnet and Phantom required');await net();if(!$('consent').checked)throw Error('Consent required');const launch=validateLaunch({name:$('name').value.trim(),symbol:$('symbol').value.trim(),uri:$('uri').value.trim(),supply:Number($('supply').value),feeBps:Number($('fee').value),threshold:Number($('threshold').value),migrationPercent:Number($('migration').value),firstBuy:$('buy').value.trim(),slippageBps:Number($('slippage').value)});
const origin=await reference($('manifest').value.trim(),false),artifact=await reference($('artifact').value.trim(),true),statement=$('statement').value.trim();
const config=Keypair.generate(),mint=Keypair.generate(),d=await json('/api/genesis',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({launch,payer:payer.toBase58(),config:config.publicKey.toBase58(),mint:mint.publicKey.toBase58()})});
if(!d.mainnet)throw Error('Mainnet required');plan={launch,origin,artifact,statement,config,mint,d,configSig:null,poolSig:null};for(const el of $('form').elements)el.disabled=true;$('connect').disabled=true;out('status',JSON.stringify({mint:mint.publicKey.toBase58(),config:config.publicKey.toBase58(),pool:d.pool,firstBuySOL:launch.firstBuy,quoteBaseUnits:d.quote,policy:'6 decimals, immutable metadata, 100% migrated LP permanent lock. Save addresses. No transaction sent.'},null,2));$('config').disabled=false;
}catch(e){out('status',e.message)}finally{busy=false}};
function checkTx(tx,signer){if(!tx.feePayer?.equals(payer)||!tx.instructions.some(i=>i.programId.toBase58()===DBC)||tx.instructions.some(i=>!programs.has(i.programId.toBase58())))throw Error('Unexpected transaction programs or payer');const req=tx.compileMessage().accountKeys.slice(0,tx.compileMessage().header.numRequiredSignatures).map(x=>x.toBase58()).sort();const expected=[payer.toBase58(),signer.publicKey.toBase58()].sort();if(req.join(',')!==expected.join(','))throw Error('Unexpected signers')}
async function simulate(phase){
 if(!plan||phase==='pool'&&!plan.configSig)throw Error('Config must finalize first');await net();prepared=null;lock();
 const signer=phase==='config'?plan.config:plan.mint,tx=Transaction.from(Buffer.from(phase==='config'?plan.d.configTx:plan.d.poolTx,'base64'));
 const bh=await conn.getLatestBlockhash('confirmed');tx.recentBlockhash=bh.blockhash;tx.feePayer=payer;tx.signatures=[];checkTx(tx,signer);tx.partialSign(signer);
 const fee=(await conn.getFeeForMessage(tx.compileMessage(),'confirmed')).value;if(fee===null)throw Error('Fee quote unavailable');
 const before=await conn.getBalance(payer,'confirmed');
 const d=await json('/api/rpc',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'simulateTransaction',params:[Buffer.from(tx.serialize({requireAllSignatures:false,verifySignatures:false})).toString('base64'),{encoding:'base64',sigVerify:false,commitment:'confirmed',accounts:{encoding:'base64',addresses:[payer.toBase58()]}}]})});
 const v=d.result?.value;if(!v||v.err||!Number.isSafeInteger(v.accounts?.[0]?.lamports))throw Error('Simulation failed: '+JSON.stringify(v?.err||d.error||'balance unavailable'));
 const cost=Math.max(0,before-v.accounts[0].lamports);prepared={phase,tx,bh,fee,cost};
 out('simulation',JSON.stringify({phase,networkFeeSOL:fee/1e9,simulatedWalletDebitSOL:cost/1e9,firstBuySOL:phase==='pool'?plan.launch.firstBuy:'0',instructions:tx.instructions.map(i=>i.programId.toBase58()),note:'Simulation estimate including balance changes; may differ at execution. Review Phantom separately. Expires with blockhash.'},null,2));
 $(phase==='config'?'signConfig':'signPool').disabled=false;
}
async function sign(phase){
 if(!prepared||prepared.phase!==phase)throw Error('Simulate first');await net();const p=prepared;prepared=null;lock();
 if(await conn.getBlockHeight('confirmed')>=p.bh.lastValidBlockHeight)throw Error('Simulation expired; reload only after checking journal');
 const message=p.tx.serializeMessage(),signed=await wallet.signTransaction(p.tx);
 if(!sameBytes(message,signed.serializeMessage())||!signed.verifySignatures())throw Error('Wallet changed transaction or missing signatures');
 const sig=base58(signed.signature);const entry={phase,signature:sig,mint:plan.mint.publicKey.toBase58(),config:plan.config.publicKey.toBase58(),pool:plan.d.pool,status:'SUBMITTED OR UNKNOWN'};
 save(entry);
 out('status','Submitted or unknown: '+sig+'\nDo not create another launch until checked.');
 const raw=signed.serialize();const sent=await conn.sendRawTransaction(raw,{skipPreflight:false,maxRetries:2});if(sent!==sig)throw Error('Signature mismatch; inspect journal');
 let final=false;for(let i=0;i<45;i++){const s=(await conn.getSignatureStatuses([sig],{searchTransactionHistory:true})).value[0];if(s?.err){save({...entry,status:'FAILED'});throw Error('Transaction failed: '+JSON.stringify(s.err))}if(s?.confirmationStatus==='finalized'){final=true;break}await new Promise(r=>setTimeout(r,2000))}
 if(!final)throw Error('Finality not established. Check journal and explorer; do not retry blindly.');
 save({...entry,status:'FINALIZED'});if(phase==='config'){plan.configSig=sig;out('status','CONFIG FINALIZED: '+sig+'\nSimulate pool creation next.');$('pool').disabled=false;return}
 plan.poolSig=sig;const state=await json('/api/genesis?mint='+entry.mint);if(!state.found||state.pool!==entry.pool||state.creator!==payer.toBase58()||state.config!==entry.config)throw Error('Pool transaction finalized, but live state does not match. Inspect journal.');
 const terminalLink=document.getElementById('trade');if(terminalLink)terminalLink.href='/terminal.html?mint='+entry.mint;
 receipt={schema:'ingraive/genesis-v1',network:'solana-mainnet',creator:payer.toBase58(),mint:entry.mint,pool:entry.pool,config:entry.config,configSignature:plan.configSig,poolSignature:sig,parameters:plan.launch,projectStatement:plan.statement,origin:plan.origin,artifact:plan.artifact,claim:'Creator-authored; no legal ownership, backing, authenticity or investment guarantee.'};
 out('receipt',JSON.stringify(receipt,null,2));out('status','POOL FINALIZED: '+sig+'\nMint '+entry.mint);$('download').disabled=$('engrave').disabled=false;$('lookup').value=entry.mint;out('readout',JSON.stringify(state,null,2));$('trade').hidden=false;
}
for(const phase of ['config','pool']){run(phase,'simulation',async()=>{try{await simulate(phase)}catch(e){$(phase).disabled=false;throw e}});run(phase==='config'?'signConfig':'signPool','status',()=>sign(phase))}
run('read','readout',async()=>{const mint=key($('lookup').value.trim());$('trade').hidden=true;const s=await json('/api/genesis?mint='+mint);out('readout',JSON.stringify(s,null,2));$('trade').href='/terminal.html?mint='+mint;$('trade').hidden=!s.found});
run('download','receipt',()=>{if(!receipt)return;const u=URL.createObjectURL(new Blob([JSON.stringify(receipt,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='genesis-'+receipt.mint+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)});
run('engrave','receipt',()=>{if(!receipt)return;sessionStorage.setItem(ORIGIN_DRAFT,JSON.stringify(receipt,null,2));location.href='/studio.html?genesis=1#create'});

// The history viewer reads public mainnet evidence; the author's wallet signs only the new link.
import {Connection,PublicKey,Transaction,TransactionInstruction,ComputeBudgetProgram} from '@solana/web3.js';
import {Buffer} from 'buffer';
import {revisionMemo,readHistory,checkAppend,finalizedMemo,ECHO_MEMO,readManifest} from './lib/echo.js';
import {recoverCore} from './lib/ig3.js';
import {signatureOK} from './lib/publication.js';
const $=id=>document.getElementById(id),out=(id,s)=>$(id).textContent=s;
const conn=new Connection(location.origin+'/api/rpc',{commitment:'finalized',wsEndpoint:'wss://api.mainnet-beta.solana.com/',disableRetryOnRateLimit:true});
const GENESIS='5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
let wallet,busy=false,history=null;
async function rpc(method,params=[]){
 const response=await fetch('/api/rpc',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(15000)});
 const j=await response.json();if(!response.ok||j.error||!('result'in j))throw Error('Mainnet RPC unavailable: '+method);return j.result;
}
async function mainnet(){if(await rpc('getGenesisHash')!==GENESIS)throw Error('Mainnet verification failed');out('network','● SOLANA MAINNET VERIFIED')}
async function readMemo(sig){if(!signatureOK(sig))throw Error('Invalid transaction signature');return finalizedMemo(await rpc('getTransaction',[sig,{encoding:'jsonParsed',commitment:'finalized',maxSupportedTransactionVersion:0}]),sig)}
async function connect(){await mainnet();wallet=window.phantom?.solana||window.solflare||window.solana;if(!wallet?.connect||!wallet.signTransaction)throw Error('Open in a Phantom or Solflare wallet browser');await wallet.connect();if(!wallet.publicKey)throw Error('Wallet not connected');out('connect',wallet.publicKey.toString().slice(0,8)+'…');return new PublicKey(wallet.publicKey.toString())}
function bind(id,fn,status){$(id).onclick=async()=>{if(busy)return;busy=true;const old=$(id).disabled;$(id).disabled=true;try{await fn()}catch(e){out(status,e?.message||'Request failed')}finally{busy=false;$(id).disabled=old}}}
function link(text,href,external=false){const a=document.createElement('a');a.textContent=text;a.href=href;if(external){a.target='_blank';a.rel='noopener noreferrer'}return a}
function show(h){history=h;$('timeline').replaceChildren();out('history-status',h.revisions.length+' linked revision(s) / verified manifest signers\nAuthor wallet: '+h.owner+'\nRoot: '+h.root+'\nSelected head: '+h.head);for(const [i,r] of h.revisions.entries()){const el=document.createElement('article');el.className='echo-row';const tag=document.createElement('p');tag.className='eyebrow';tag.textContent=(i===0?'SELECTED HEAD / ':'')+'REVISION '+(h.revisions.length-i)+' / SLOT '+r.slot;const title=document.createElement('h3');title.textContent=r.label+' / '+r.metadata.name;const meta=document.createElement('code');meta.textContent='IG'+r.metadata.version+' / '+r.metadata.size+' stored bytes / SHA-256 '+r.metadata.hash;const code=document.createElement('code');code.textContent='Revision: '+r.signature+'\nManifest: '+r.manifest;el.append(tag,title,meta,code,link('RECOVER & VERIFY FILE ↗','/studio.html?ref='+encodeURIComponent(r.manifest)+'#recover'),link('OPEN SIGNAL ↗','/network.html?ref='+encodeURIComponent(r.manifest)+'#signal'),link('REVISION TX ↗','https://explorer.solana.com/tx/'+r.signature,true),link('HISTORY AT THIS REVISION ↗','/echo.html?head='+r.signature+'#history'),link('CREATE NEXUS PROJECT ↗','/nexus.html?manifest='+encodeURIComponent(r.manifest)+'&echo='+encodeURIComponent(r.signature)+'#publish'));$('timeline').append(el)}$('share').disabled=false;$('append').disabled=false}
async function trace(){history=null;$('share').disabled=true;$('append').disabled=true;$('timeline').replaceChildren();const head=$('head').value.trim();if(!signatureOK(head))throw Error('Enter an ECHO revision signature');out('history-status','Reading finalized revision history…');await mainnet();show(await readHistory(head,readMemo))}
function base58(bytes){const a='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';let n=0n;for(const b of bytes)n=n*256n+BigInt(b);let s='';while(n){s=a[Number(n%58n)]+s;n/=58n}for(const b of bytes){if(b!==0)break;s='1'+s}return s}
async function publish(){
 if(!$('consent').checked)throw Error('Confirm mainnet consent');
 $('pending-link').hidden=true;
 const manifest=$('manifest').value.trim(),previous=$('previous').value.trim()||'-',label=$('label').value.trim(),memo=revisionMemo(previous,manifest,label);
 if(!navigator.locks)throw Error('Use a browser supporting Web Locks');
 await navigator.locks.request('ingraive-mainnet-write',{ifAvailable:true},async lock=>{
 if(!lock)throw Error('Another iNGRAiVE write is running');
 const payer=await connect(),owner=payer.toString();
 out('publish-status','Verifying predecessor and full engraving bytes…');
 const h=previous==='-'?null:await readHistory(previous,readMemo);
 checkAppend(h,manifest,owner);await readManifest(manifest,readMemo,owner);
 const recovered=await recoverCore(manifest,readMemo);if(recovered.payer!==owner)throw Error('Use the engraving author wallet');
 const block=await conn.getLatestBlockhash('finalized');
 const tx=new Transaction({feePayer:payer,recentBlockhash:block.blockhash}).add(ComputeBudgetProgram.setComputeUnitLimit({units:400000}),new TransactionInstruction({programId:new PublicKey(ECHO_MEMO),keys:[],data:Buffer.from(memo)}));
 const fee=(await conn.getFeeForMessage(tx.compileMessage(),'finalized')).value;if(!Number.isSafeInteger(fee)||fee<0)throw Error('Fee estimate unavailable');
 if(!confirm('Publish public ECHO revision '+label+'? Estimated network fee: '+fee/1e9+' SOL. Manifest and previous revision are immutable.'))throw Error('Publication cancelled');
 if(wallet.publicKey?.toString()!==owner)throw Error('Wallet changed');
 const expectedMessage=Buffer.from(tx.serializeMessage());
 const signed=await wallet.signTransaction(tx);
 if(!signed.verifySignatures()||!Buffer.from(signed.serializeMessage()).equals(expectedMessage)||!signed.signature)throw Error('Wallet returned an unexpected transaction');
 const signature=base58(signed.signature),raw=Buffer.from(signed.serialize()).toString('base64');
 if(!signatureOK(signature))throw Error('Invalid signed transaction signature');
 const simulation=await rpc('simulateTransaction',[raw,{encoding:'base64',sigVerify:true,commitment:'confirmed'}]);
 if(!simulation?.value||simulation.value.err)throw Error('Revision simulation failed');
 $('pending-link').href='https://explorer.solana.com/tx/'+signature;$('pending-link').hidden=false;$('head').value=signature;
 out('publish-status','Signed transaction: '+signature+'\nSubmitting. If interrupted, check the signature before retrying.');
 try{
 const sent=await rpc('sendTransaction',[raw,{encoding:'base64',skipPreflight:false,preflightCommitment:'confirmed',maxRetries:3}]);if(sent!==signature)throw Error('Signature mismatch');
 let finalized=false;
 for(let i=0;i<30;i++){const st=(await rpc('getSignatureStatuses',[[signature],{searchTransactionHistory:true}]))?.value?.[0];if(st?.err)throw Error('Transaction failed');if(st?.confirmationStatus==='finalized'){finalized=true;break}await new Promise(r=>setTimeout(r,2000))}
 if(!finalized)throw Error('Finality not observed');
 const verified=await readMemo(signature);if(verified.payer!==owner||verified.memo!==memo)throw Error('Finalized record mismatch');
 const chain=await readHistory(signature,readMemo);show(chain);$('consent').checked=false;out('publish-status','FINALIZED ECHO REVISION / '+signature);location.hash='history';
 }catch(e){throw Error((e?.message||'Submission uncertain')+'\nInspect '+signature+' before publishing again. No automatic retry.')}
 });
}
bind('connect',connect,'network');bind('trace',trace,'history-status');bind('publish-btn',publish,'publish-status');
$('share').onclick=async()=>{if(!history)return;const url=location.origin+'/echo.html?head='+history.head+'#history';try{await navigator.clipboard.writeText(url);out('history-status',$('history-status').textContent+'\nCopied: '+url)}catch{out('history-status',$('history-status').textContent+'\n'+url)}};
$('append').onclick=()=>{if(history){$('previous').value=history.head;location.hash='publish';$('manifest').focus()}};
const p=new URLSearchParams(location.search);if(signatureOK(p.get('manifest')))$('manifest').value=p.get('manifest');if(signatureOK(p.get('head'))){$('head').value=p.get('head');$('trace').click()}else mainnet().catch(e=>out('network',e.message));

// Browse the convenience index; verify signed records directly on mainnet.
import {Connection,PublicKey,Transaction,TransactionInstruction,ComputeBudgetProgram} from '@solana/web3.js';
import {Buffer} from 'buffer';
import {signatureOK,ownerBytes} from './lib/publication.js';
import {ECHO_MEMO,finalizedMemo,readHistory} from './lib/echo.js';
import {recoverCore} from './lib/ig3.js';
import {nexusMemo,parseNexus,readNexus,verifyProject,verifyCollection,scanCandidates} from './lib/nexus.js';
const $=id=>document.getElementById(id),out=(id,s)=>$(id).textContent=s;
const conn=new Connection(location.origin+'/api/rpc',{commitment:'finalized',wsEndpoint:'wss://api.mainnet-beta.solana.com/',disableRetryOnRateLimit:true});
const GENESIS='5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d',PENDING='ingraive-nexus-pending-v1';
let wallet,busy=false,cursor=null,activeQuery=null,seenIndex=new Set();
async function rpc(method,params=[]){
 const r=await fetch('/api/rpc',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(15000)});
 const j=await r.json();if(!r.ok||j.error||!('result'in j))throw Error('Mainnet RPC unavailable: '+method);return j.result;
}
async function mainnet(){if(await rpc('getGenesisHash')!==GENESIS)throw Error('Mainnet verification failed');out('network','● SOLANA MAINNET VERIFIED')}
async function readMemo(sig){if(!signatureOK(sig))throw Error('Invalid transaction signature');return finalizedMemo(await rpc('getTransaction',[sig,{encoding:'jsonParsed',commitment:'finalized',maxSupportedTransactionVersion:0}]),sig)}
async function connect(){await mainnet();wallet=window.phantom?.solana||window.solflare||window.solana;if(!wallet?.connect||!wallet.signTransaction)throw Error('Open in Phantom or Solflare wallet browser');await wallet.connect();if(!wallet.publicKey)throw Error('Wallet not connected');const p=new PublicKey(wallet.publicKey.toString());out('connect',p.toString().slice(0,8)+'…');return p}
function bind(id,fn,status){$(id).onclick=async()=>{if(busy)return;busy=true;$(id).disabled=true;try{await fn()}catch(e){out(status,e?.message||'Request failed')}finally{busy=false;$(id).disabled=false}}}
function el(tag,value){const node=document.createElement(tag);node.textContent=value;return node}
function link(text,href,external=false){const a=el('a',text);a.href=href;if(external){a.target='_blank';a.rel='noopener noreferrer'}return a}
const recordURL=s=>'/nexus.html?record='+encodeURIComponent(s)+'#record';
const creatorURL=s=>'/nexus.html?owner='+encodeURIComponent(s)+'#creator';
const recoverURL=s=>'/studio.html?ref='+encodeURIComponent(s)+'#recover';
const signalURL=s=>'/network.html?ref='+encodeURIComponent(s)+'#signal';
function card(title,tag,description){const a=document.createElement('article');a.className='nexus-card';const t=el('span',tag);t.className='eyebrow';a.append(t,el('h3',title));if(description)a.append(el('p',description));return a}
function indexCard(r){const a=card(String(r.name||'Untitled'),String(r.category||'artifact').toUpperCase()+' / INDEXED',String(r.stored_bytes)+' stored bytes');a.append(el('code','Creator: '+r.owner),el('code','Manifest: '+r.signature),link('CREATOR ↗',creatorURL(r.owner)),link('RECOVER ↗',recoverURL(r.signature)),link('SIGNAL ↗',signalURL(r.signature)));return a}
function recordCard(r){const a=card(r.name,r.kind.toUpperCase()+' / SIGNED METADATA',r.bio||r.description);a.append(el('code','Wallet: '+r.owner),el('code','Slot: '+r.slot),link('OPEN RECORD ↗',recordURL(r.signature)),link('CREATOR ↗',creatorURL(r.owner)));return a}
async function getIndex(params){const r=await fetch('/api/memory-index?'+new URLSearchParams(params),{signal:AbortSignal.timeout(15000)}),j=await r.json();if(!r.ok||!Array.isArray(j.records))throw Error(j.error||'Directory unavailable');return j}
async function search(append=false){
 if(!append){activeQuery={q:$('query').value.trim(),category:$('category').value};cursor=null;seenIndex=new Set();$('directory').replaceChildren()}
 out('directory-status','Reading public archive…');$('more').hidden=true;
 const query=activeQuery;const j=await getIndex({...query,...(append&&cursor?{before:cursor}:{})});if(query!==activeQuery)return;
 for(const r of j.records){if(signatureOK(r.signature)&&!seenIndex.has(r.signature)){seenIndex.add(r.signature);$('directory').append(indexCard(r))}}
 cursor=j.next||null;$('more').hidden=!cursor;out('directory-status',seenIndex.size?seenIndex.size+' indexed engraving(s) loaded.':'No indexed engravings found. Publish an eligible engraving in Memory Network.');
}
async function creator(){
 const owner=$('owner').value.trim();ownerBytes(owner);$('profile').replaceChildren();$('creator-records').replaceChildren();$('creator-index').replaceChildren();out('creator-status','Reading recent signed metadata and archive entries…');
 await mainnet();const [chain,index]=await Promise.allSettled([rpc('getSignaturesForAddress',[owner,{commitment:'finalized',limit:100}]),getIndex({owner})]);
 let found=[],skipped=0;
 if(chain.status==='fulfilled'){
  const refs=scanCandidates(chain.value);
  for(let i=0;i<refs.length;i+=4){const batch=await Promise.allSettled(refs.slice(i,i+4).map(s=>readNexus(s,readMemo,owner)));for(const x of batch){if(x.status==='fulfilled')found.push(x.value);else skipped++}}
  const profile=found.find(r=>r.kind==='profile');if(profile)$('profile').append(recordCard(profile));
  for(const r of found.filter(r=>r.kind!=='profile'))$('creator-records').append(recordCard(r));
 }
 if(index.status==='fulfilled')for(const r of index.value.records)if(signatureOK(r.signature))$('creator-index').append(indexCard(r));
 out('creator-status','Wallet: '+owner+'\n'+(chain.status==='fulfilled'?found.length+' recent verified metadata record(s); '+skipped+' unavailable or invalid.':'Wallet history unavailable.')+'\n'+(index.status==='fulfilled'?index.value.records.length+' indexed engraving(s) in first page.':'Archive unavailable.')+'\nShare creator: '+location.origin+creatorURL(owner));
}
async function displayRecord(){
 const sig=$('reference').value.trim();$('record-view').replaceChildren();out('record-status','Verifying finalized metadata…');await mainnet();
 const r=await readNexus(sig,readMemo);const a=recordCard(r);a.append(el('code','Record: '+r.signature),link('SOLANA TRANSACTION ↗','https://explorer.solana.com/tx/'+r.signature,true));
 if(r.kind==='project'){
  const m=await verifyProject(r,readMemo);a.append(el('p','Verified manifest signer / IG'+m.version+' / '+m.name),el('code','SHA-256: '+m.hash),link('RECOVER & VERIFY BYTES ↗',recoverURL(r.manifest)),link('OPEN SIGNAL ↗',signalURL(r.manifest)));
  a.append(link('PHANTOM RECOVERY ↗','/phantom.html?manifest='+encodeURIComponent(r.manifest)+'&nexus='+encodeURIComponent(r.signature)+(r.echo?'&echo='+encodeURIComponent(r.echo):'')));
  if(r.echo)a.append(link('VERIFY ECHO HISTORY ↗','/echo.html?head='+encodeURIComponent(r.echo)+'#history'));
 }else if(r.kind==='collection'){
  const projects=await verifyCollection(r,readMemo);
  for(const p of projects){const sub=recordCard(p);a.append(sub)}
 }
 const copy=el('button','COPY RECORD LINK');copy.onclick=async()=>{const url=location.origin+recordURL(r.signature);try{await navigator.clipboard.writeText(url);copy.textContent='COPIED'}catch{out('record-status',url)}};a.append(copy);$('record-view').append(a);
 out('record-status','FINALIZED / METADATA VERIFIED\n'+location.origin+recordURL(r.signature)+'\nFile bytes and full ECHO ancestry are verified via their separate recovery links.');
}
function base58(bytes){const a='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';let n=0n;for(const b of bytes)n=n*256n+BigInt(b);let s='';while(n){s=a[Number(n%58n)]+s;n/=58n}for(const b of bytes){if(b!==0)break;s='1'+s}return s}
function pending(){const raw=localStorage.getItem(PENDING);if(!raw)return null;const p=JSON.parse(raw);if(!signatureOK(p.signature)||!Number.isSafeInteger(p.lastValidBlockHeight))throw Error('Invalid saved submission; inspect browser storage before retrying');return p}
function showPending(p){$('pending-link').hidden=!p;if(p)$('pending-link').href='https://explorer.solana.com/tx/'+p.signature}
async function checkPending(){
 const p=pending();showPending(p);if(!p){out('publish-status','No saved submission in this browser.');return}
 await mainnet();const st=(await rpc('getSignatureStatuses',[[p.signature],{searchTransactionHistory:true}]))?.value?.[0];
 if(st?.err){localStorage.removeItem(PENDING);out('publish-status','Previous submission failed: '+p.signature);return}
 if(st?.confirmationStatus==='finalized'){const r=await readNexus(p.signature,readMemo);if(r.owner!==p.owner||nexusMemo(r)!==p.memo)throw Error('Saved submission does not match finalized record');localStorage.removeItem(PENDING);$('reference').value=p.signature;out('publish-status','FINALIZED / '+location.origin+recordURL(p.signature));return}
 if(!st&&await rpc('getBlockHeight',[{commitment:'finalized'}])>p.lastValidBlockHeight){if(confirm('No transaction found and blockhash expired. Clear this checkpoint? Check the explorer first.')){localStorage.removeItem(PENDING);out('publish-status','Expired checkpoint cleared.');return}}
 out('publish-status','Submission still pending or uncertain: '+p.signature+'\nCheck again before publishing another record.');
}
function formRecord(){const kind=$('kind').value,name=$('name').value.trim(),description=$('description').value.trim();if(kind==='profile')return {kind,name,bio:description};if(kind==='project')return {kind,name,description,category:$('project-category').value,manifest:$('manifest').value.trim(),echo:$('echo').value.trim()};return {kind,name,description,projects:$('projects').value.trim().split(/\s+/).filter(Boolean)}}
async function publish(){
 if(!$('consent').checked)throw Error('Confirm public mainnet consent');if(!navigator.locks)throw Error('Use a browser supporting Web Locks');
 const memo=nexusMemo(formRecord()),p=parseNexus(memo);
 await navigator.locks.request('ingraive-mainnet-write',{ifAvailable:true},async lock=>{
  if(!lock)throw Error('Another iNGRAiVE write is running');if(pending())throw Error('Check previous submission before publishing again');
  const payer=await connect(),owner=payer.toString();
  out('publish-status','Verifying referenced records…');
  if(p.kind==='project'){await verifyProject({...p,owner,slot:Infinity},readMemo);const recovered=await recoverCore(p.manifest,readMemo);if(recovered.payer!==owner)throw Error('Only the engraving signer can publish a project');if(p.echo){const h=await readHistory(p.echo,readMemo);if(h.owner!==owner||h.revisions[0].manifest!==p.manifest)throw Error('ECHO lineage mismatch')}}
  if(p.kind==='collection')await verifyCollection({...p,slot:Infinity},readMemo);
  const block=await conn.getLatestBlockhash('finalized');
  const tx=new Transaction({feePayer:payer,recentBlockhash:block.blockhash}).add(ComputeBudgetProgram.setComputeUnitLimit({units:800000}),new TransactionInstruction({programId:new PublicKey(ECHO_MEMO),keys:[],data:Buffer.from(memo)}));
  tx.serialize({requireAllSignatures:false,verifySignatures:false});
  const fee=(await conn.getFeeForMessage(tx.compileMessage(),'finalized')).value;if(!Number.isSafeInteger(fee)||fee<0)throw Error('Fee estimate unavailable');
  if(!confirm('Publish '+p.kind+' "'+p.name+'"? Estimated network fee '+fee/1e9+' SOL. Public metadata cannot be erased.'))throw Error('Publication cancelled');
  if(wallet.publicKey?.toString()!==owner)throw Error('Wallet changed');
  const expected=Buffer.from(tx.serializeMessage()),signed=await wallet.signTransaction(tx);
  if(!signed.verifySignatures()||!Buffer.from(signed.serializeMessage()).equals(expected)||!signed.signature)throw Error('Wallet returned unexpected transaction');
  const signature=base58(signed.signature),raw=Buffer.from(signed.serialize()).toString('base64');
  const sim=await rpc('simulateTransaction',[raw,{encoding:'base64',sigVerify:true,commitment:'confirmed'}]);if(!sim?.value||sim.value.err)throw Error('Simulation failed');
  const checkpoint={signature,owner,memo,lastValidBlockHeight:block.lastValidBlockHeight};localStorage.setItem(PENDING,JSON.stringify(checkpoint));showPending(checkpoint);out('publish-status','Signed / '+signature+'\nSubmitting. Check saved submission if interrupted.');
  try{const sent=await rpc('sendTransaction',[raw,{encoding:'base64',skipPreflight:false,preflightCommitment:'confirmed',maxRetries:3}]);if(sent!==signature)throw Error('Signature mismatch');
   let finalized=false;for(let i=0;i<30;i++){const st=(await rpc('getSignatureStatuses',[[signature],{searchTransactionHistory:true}]))?.value?.[0];if(st?.err)throw Error('Transaction failed');if(st?.confirmationStatus==='finalized'){finalized=true;break}await new Promise(r=>setTimeout(r,2000))}
   if(!finalized)throw Error('Finality not yet observed');const r=await readNexus(signature,readMemo);if(r.owner!==owner||nexusMemo(r)!==memo)throw Error('Finalized record mismatch');
   localStorage.removeItem(PENDING);$('consent').checked=false;$('reference').value=signature;out('publish-status','FINALIZED / '+location.origin+recordURL(signature));location.hash='record';
   try{await displayRecord()}catch(e){out('record-status','Record finalized; viewer temporarily unavailable: '+e.message)}
  }catch(e){throw Error(e.message+'\nInspect '+signature+' and check previous submission before retrying.')}
 });
}
function kind(){const k=$('kind').value;$('project-fields').hidden=k!=='project';$('collection-fields').hidden=k!=='collection';$('description').maxLength=k==='collection'?96:200;$('name').maxLength=k==='project'?64:48}
$('kind').onchange=kind;kind();bind('connect',connect,'network');bind('search',()=>search(),'directory-status');bind('more',()=>search(true),'directory-status');bind('find-owner',creator,'creator-status');bind('my-wallet',async()=>{$('owner').value=(await connect()).toString();await creator()},'creator-status');bind('read-record',displayRecord,'record-status');bind('submit',publish,'publish-status');bind('check-pending',async()=>{if(!navigator.locks)throw Error('Web Locks required');await navigator.locks.request('ingraive-mainnet-write',{ifAvailable:true},async lock=>{if(!lock)throw Error('A write is in progress');await checkPending()})},'publish-status');
const params=new URLSearchParams(location.search);
if(signatureOK(params.get('manifest'))){$('kind').value='project';kind();$('manifest').value=params.get('manifest');if(signatureOK(params.get('echo')))$('echo').value=params.get('echo');location.hash='publish'}
if(signatureOK(params.get('record'))){$('reference').value=params.get('record');$('read-record').click()}else if(params.get('owner')){$('owner').value=params.get('owner');$('find-owner').click()}else mainnet().catch(e=>out('network',e.message));
search().catch(e=>out('directory-status',e.message));try{showPending(pending())}catch(e){out('publish-status',e.message)}

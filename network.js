// The network joins discovery to independent browser recovery. Wallets only authorize listing.
import { Buffer } from 'buffer';
import { recoverCore } from './lib/ig3.js';
import { BUNDLE_MIME,showBundle } from './lib/bundle.js';
import { publicationMessage, signatureOK } from './lib/publication.js';
import { runIsolated } from './runtime/isolation.js';
const $=id=>document.getElementById(id), enc=new TextEncoder(),dec=new TextDecoder();
const GENESIS='5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d',MEMO='MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';
let wallet,current,objectUrl,next=null,searchVersion=0,busy=false;
async function rpc(method,params=[]){
  const r=await fetch('/api/rpc',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(15000)});
  const j=await r.json();if(!r.ok||j.error||!('result'in j))throw Error('Mainnet RPC unavailable');return j.result;
}
async function mainnet(){if(await rpc('getGenesisHash')!==GENESIS)throw Error('Mainnet network mismatch');}
mainnet().then(()=>$('network').textContent='● SOLANA MAINNET VERIFIED').catch(()=>$('network').textContent='MAINNET RPC UNAVAILABLE / recovery disabled until restored');
function status(id,text){$(id).textContent=text;}
async function connect(){
  wallet=window.phantom?.solana||window.solflare||window.solana;
  if(!wallet?.connect||!wallet.signMessage)throw Error('Use Phantom or Solflare with message signing');
  await wallet.connect();if(!wallet.publicKey)throw Error('Wallet not connected');
  const owner=wallet.publicKey.toString();status('connect',owner.slice(0,6)+'…');$('creator').value=owner;return owner;
}
$('connect').onclick=()=>connect().catch(e=>status('publication',e.message));
function button(label,fn){const b=document.createElement('button');b.textContent=label;b.onclick=fn;return b}
function render(record){
  const el=document.createElement('article');el.className='record';
  const title=document.createElement('h3');title.textContent=record.name||'Unnamed engraving';
  const meta=document.createElement('small');meta.textContent=record.category.toUpperCase()+' / '+record.stored_bytes+' bytes / '+record.flags+' / indexed '+new Date(record.created_at).toLocaleString();
  const owner=document.createElement('code');owner.textContent='Wallet: '+record.owner;
  const ref=document.createElement('code');ref.textContent='Manifest: '+record.signature;
  const hash=document.createElement('code');hash.textContent='SHA-256: '+record.digest;
  const actions=document.createElement('div');actions.className='actions';
  actions.append(button('RECOVER',()=>{$('reference').value=record.signature;location.hash='signal';recover()}),button('CREATOR',()=>{$('creator').value=record.owner;profile()}));
  if(record.previous)actions.append(button('PREVIOUS REVISION',()=>{$('reference').value=record.previous;location.hash='signal';recover()}));
  const link=document.createElement('a');link.href='https://explorer.solana.com/tx/'+encodeURIComponent(record.signature);link.target='_blank';link.rel='noopener noreferrer';link.textContent='ON-CHAIN TX ↗';actions.append(link);
  el.append(title,meta,owner,ref,hash,actions);return el;
}
async function search({append=false,owner=''}={}){
  const version=++searchVersion;if(!append){$('records').replaceChildren();next=null}
  $('more').hidden=true;
  try{
    const q=new URLSearchParams({q:$('query').value,category:$('filter').value,owner});
    if(append&&next)q.set('before',next);
    const r=await fetch('/api/memory-index?'+q),j=await r.json();if(!r.ok)throw Error(j.error||'Archive unavailable');if(version!==searchVersion)return;
    if(!j.records.length&&!append)status('records','No indexed records found. Be the first to publish an eligible IG2/IG3 engraving.');
    else for(const item of j.records)$('records').append(render(item));
    next=j.next;$('more').hidden=!next;$('more').onclick=()=>search({append:true,owner});
  }catch(e){if(version===searchVersion)status('records',e.message)}
}
$('search').onclick=()=>search();$('query').onkeydown=e=>{if(e.key==='Enter')search()};
$('sources').onclick=()=>{$('filter').value='source';$('query').value='';location.hash='archive';search()};
function profile(){$('query').value='';$('filter').value='';location.hash='archive';search({owner:$('creator').value.trim()})}
$('profile').onclick=profile;
$('publish').onclick=async()=>{
  if(busy)return;busy=true;$('publish').disabled=true;
  try{
    if(!$('publish-consent').checked)throw Error('Confirm public listing consent');
    const owner=wallet?.publicKey?.toString()||await connect();
    const p={owner,signature:$('publish-ref').value.trim(),category:$('category').value,previous:$('previous').value.trim(),expires:Date.now()+240000};
    if(!signatureOK(p.signature))throw Error('Enter a valid manifest signature');
    status('publication','Review the publication message in your wallet. No transaction fee for this signature.');
    const result=await wallet.signMessage(enc.encode(publicationMessage(p)),'utf8');
    p.proof=Buffer.from(result.signature||result).toString('base64');
    status('publication','Checking finalized transaction chain…');
    const r=await fetch('/api/memory-index',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(p)}),j=await r.json();
    if(!r.ok)throw Error(j.error||'Publication failed');status('publication','INDEXED / '+p.signature);$('publish-consent').checked=false;await search();
  }catch(e){status('publication',e.message)}finally{busy=false;$('publish').disabled=false}
};
async function readMemo(sig){
  const tx=await rpc('getTransaction',[sig,{encoding:'jsonParsed',commitment:'finalized',maxSupportedTransactionVersion:0}]);
  const m=tx?.transaction?.message,payer=m?.accountKeys?.[0],memos=m?.instructions?.filter(x=>x.programId===MEMO);
  if(!tx?.meta||tx.meta.err||!payer?.signer||tx.transaction.signatures?.[0]!==sig||memos?.length!==1||typeof memos[0].parsed!=='string')throw Error('Finalized Memo unavailable');
  return {payer:payer.pubkey,memo:memos[0].parsed};
}
async function gunzip(bytes,limit){
  const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  let total=0;const parts=[];try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>limit)throw Error('Decoded data exceeds protocol limit');parts.push(value)}}finally{await reader.cancel().catch(()=>{})}
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}
function clearRecovery(){current=null;$('download').disabled=true;$('run').disabled=true;$('media').replaceChildren();$('runtime').replaceChildren();status('source-preview','');if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null}}
async function recover(){
  if(busy)return;busy=true;$('recover').disabled=true;clearRecovery();
  try{
    const reference=$('reference').value.trim();if(!signatureOK(reference))throw Error('Enter a valid IG2 manifest signature');
    status('proof','Reading finalized chain and verifying stored SHA-256…');await mainnet();
    const r=await recoverCore(reference,readMemo);
    status('proof','VERIFIED STORED SHA-256: '+r.hash+'\nWALLET: '+r.payer+'\nNAME: '+r.name+'\nENCODING: '+r.flags);
    if(r.flags.includes('e')){status('proof',$('proof').textContent+'\nEncrypted: open Studio to decrypt locally.');return}
    const data=r.flags.includes('g')?await gunzip(r.data,r.rawLimit):r.data;
    if(data.length>r.rawLimit)throw Error('Recovered data exceeds limit');
    if(r.mime===BUNDLE_MIME)showBundle($('media'),data);
    current={...r,data};$('download').disabled=false;
    const mime=r.mime.toLowerCase().split(';')[0].trim();
    const images=['image/png','image/jpeg','image/gif','image/webp'],audio=['audio/wav','audio/mpeg','audio/ogg','audio/webm'],video=['video/mp4','video/webm'];
    const tag=images.includes(mime)?'img':audio.includes(mime)?'audio':video.includes(mime)?'video':'';
    if(tag){objectUrl=URL.createObjectURL(new Blob([data],{type:mime}));const el=document.createElement(tag);el.src=objectUrl;if(tag==='img')el.alt=r.name;else el.controls=true;$('media').append(el)}
    const isHtml=r.mime!==BUNDLE_MIME&&(mime==='text/html'||/\.html?$/i.test(r.name));
    if(isHtml||mime.startsWith('text/')||mime==='application/json'||/\.(js|css|json|md|txt)$/i.test(r.name))status('source-preview',dec.decode(data));
    $('run').disabled=!isHtml;
  }catch(e){status('proof',e.message)}finally{busy=false;$('recover').disabled=false}
}
$('recover').onclick=recover;
$('download').onclick=()=>{if(!current)return;const url=URL.createObjectURL(new Blob([current.data],{type:'application/octet-stream'}));const a=document.createElement('a');a.href=url;a.download=current.name.replace(/[^a-zA-Z0-9._ -]/g,'_')||'artifact.bin';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$('run').onclick=()=>{if(current&&confirm('Run this verified but untrusted HTML in a restricted frame? Do not enter secrets.'))runIsolated($('runtime'),dec.decode(current.data))};
$('demo').onclick=async()=>{try{const r=await fetch('/ghost-runner.html');if(!r.ok)throw Error();runIsolated($('demo-frame'),await r.text())}catch{status('demo-frame','Demo unavailable')}};
const params=new URLSearchParams(location.search);if(signatureOK(params.get('ref'))){$('reference').value=params.get('ref');location.hash='signal';recover()}if(signatureOK(params.get('publish'))){$('publish-ref').value=params.get('publish');$('publish-ref').closest('details').open=true;location.hash='archive'}
$('stop-run').onclick=()=>$('runtime').replaceChildren();
$('share').onclick=async()=>{const ref=$('reference').value.trim();if(!signatureOK(ref)){status('proof','Enter a valid manifest signature');return}const link=location.origin+'/network.html?ref='+encodeURIComponent(ref)+'#signal';try{await navigator.clipboard.writeText(link);status('proof',$('proof').textContent+'\nCopied: '+link)}catch{status('proof',$('proof').textContent+'\n'+link)}};
search();

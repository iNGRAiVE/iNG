// The index is a convenience. Solana is the source of evidence.
import { reconstructStored } from './ig2.js';
import { signatureOK } from './publication.js';
const GENESIS='5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
const MEMO='MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';
export async function verifyEngraving(signature, rpcUrl=process.env.SOLANA_RPC_URL) {
  if(!rpcUrl) throw Error('Mainnet RPC not configured');
  if(!signatureOK(signature)) throw Error('Invalid manifest');
  const deadline=Date.now()+40000;
  async function rpc(method,params=[]) {
    const remaining=deadline-Date.now();
    if(remaining<=0) throw Error('Verification timed out');
    const r=await fetch(rpcUrl,{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(Math.min(remaining,8000))});
    const j=await r.json();
    if(!r.ok||j.error||!('result' in j)) throw Error('RPC unavailable');
    return j.result;
  }
  if(await rpc('getGenesisHash')!==GENESIS) throw Error('Wrong network');
  return reconstructStored(signature,async sig=>{
    const tx=await rpc('getTransaction',[sig,{encoding:'jsonParsed',commitment:'finalized',maxSupportedTransactionVersion:0}]);
    const m=tx?.transaction?.message,payer=m?.accountKeys?.[0];
    const memos=m?.instructions?.filter(x=>x.programId===MEMO);
    if(!tx?.meta||tx.meta.err||!payer?.signer||tx.transaction.signatures?.[0]!==sig||memos?.length!==1||typeof memos[0].parsed!=='string')
      throw Error('Invalid finalized Memo transaction');
    return {payer:payer.pubkey,memo:memos[0].parsed};
  });
}

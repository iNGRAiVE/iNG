// The browser needs RPC access, but the upstream credentials belong on the server. Keep the
// method allowlist and mainnet check at this boundary.

import {failoverRead} from '../lib/economy-rpc.js';
import {ownerBytes} from '../lib/publication.js';
const MAINNET = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
const allowed = new Set([
  'getGenesisHash',
  'getBalance',
  'getLatestBlockhash',
  'getMinimumBalanceForRentExemption',
  'getTransaction',
  'getFeeForMessage',
  'simulateTransaction',
  'sendTransaction',
  'getSignatureStatuses',
  'getBlockHeight',
  'getAccountInfo',
  'getTokenAccountBalance',
  'getSlot',
  'getSignaturesForAddress',
]);
let checked = 0;
async function upstream(payload) {
  const response = await fetch(process.env.SOLANA_RPC_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw Error('RPC unavailable');
  return response.json();
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST required' });
  if (!process.env.SOLANA_RPC_URL) return res.status(503).json({ error: 'RPC not configured' });
  const b = req.body;
  if (
    !b ||
    Array.isArray(b) ||
    b.jsonrpc !== '2.0' ||
    !allowed.has(b.method) ||
    JSON.stringify(b).length > 9000
  )
    return res
      .status(400)
      .json({
        jsonrpc: '2.0',
        id: b?.id ?? null,
        error: { code: -32600, message: 'RPC method or payload not permitted' },
      });
  if (
    b.method === 'getSignatureStatuses' &&
    (!Array.isArray(b.params?.[0]) || b.params[0].length > 5)
  )
    return res
      .status(400)
      .json({ jsonrpc: '2.0', id: b.id, error: { code: -32602, message: 'Too many signatures' } });
  if(b.method==='getSignaturesForAddress'){
    try {
      if(!Array.isArray(b.params)||b.params.length!==2)throw Error();
      ownerBytes(b.params[0]);
      const o=b.params[1];
      if(!o||o.commitment!=='finalized'||!Number.isInteger(o.limit)||o.limit<1||o.limit>100||Object.keys(o).some(k=>!['commitment','limit'].includes(k)))throw Error();
    }catch{return res.status(400).json({jsonrpc:'2.0',id:b.id,error:{code:-32602,message:'Bounded finalized wallet scan required'}})}
  }
  try {
    if (Date.now() - checked > 60000) {
      const g = await upstream({ jsonrpc: '2.0', id: 1, method: 'getGenesisHash' });
      if (g.result !== MAINNET) throw Error('Wrong network');
      checked = Date.now();
    }
    const data = await upstream(b);
    if (data.error)
      return res.status(200).json({
        jsonrpc: '2.0',
        id: b.id,
        error: {
          code: Number(data.error.code) || -32000,
          message: String(data.error.message || 'RPC error')
            .slice(0, 300)
            .replace(/https?:\/\/\S+/g, '[redacted]'),
        },
      });
    return res.status(200).json({ jsonrpc: '2.0', id: b.id, result: data.result });
  } catch {
    try {
      const result=await failoverRead(b.method,b.params||[]);
      res.setHeader('X-Read-Source','secondary');
      return res.status(200).json({jsonrpc:'2.0',id:b.id,result});
    } catch {}
    return res
      .status(503)
      .json({
        jsonrpc: '2.0',
        id: b.id,
        error: { code: -32000, message: 'Mainnet RPC unavailable or network mismatch' },
      });
  }
}

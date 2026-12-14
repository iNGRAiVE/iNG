// A manifest is a retrieval reference, not proof on its own. For IG1 we follow the finalized
// linked records and compare the reconstructed bytes with the stored digest.

import { createHash } from 'node:crypto';
const MAINNET = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d',
  MEMO = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',
  CHUNK = 240,
  LIMIT = 4096;
const sigOK = (s) => typeof s === 'string' && /^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(s);
async function rpc(method, params, deadline) {
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw Error('Timeout');
  const r = await fetch(process.env.SOLANA_RPC_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(Math.min(6000, remaining)),
  });
  const j = await r.json();
  if (!r.ok || j.error || !('result' in j)) throw Error('RPC unavailable');
  return j.result;
}
async function read(sig, deadline) {
  if (!sigOK(sig)) throw Error('Invalid signature');
  const t = await rpc(
    'getTransaction',
    [sig, { encoding: 'jsonParsed', commitment: 'finalized', maxSupportedTransactionVersion: 0 }],
    deadline,
  );
  const m = t?.transaction?.message,
    owner = m?.accountKeys?.[0];
  if (!t?.meta || t.meta.err || !owner?.signer || t.transaction.signatures?.[0] !== sig)
    throw Error('Invalid transaction');
  const memo = m.instructions?.find(
    (x) => x.programId === MEMO && typeof x.parsed === 'string' && x.parsed.startsWith('IG1'),
  );
  if (!memo) throw Error('Not an engraving');
  return { owner: owner.pubkey, parts: memo.parsed.split('|') };
}
function decode(s) {
  if (
    typeof s !== 'string' ||
    s.length > 1024 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(s)
  )
    throw Error('Invalid base64');
  return Buffer.from(s, 'base64');
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'GET required' });
  }
  const sig = req.query?.signature;
  if (!sigOK(sig))
    return res
      .status(400)
      .json({ verified: false, error: 'Provide a valid finalized manifest signature.' });
  if (!process.env.SOLANA_RPC_URL)
    return res.status(503).json({ verified: false, error: 'RPC unavailable' });
  try {
    const deadline = Date.now() + 45000;
    if ((await rpc('getGenesisHash', [], deadline)) !== MAINNET)
      return res.status(503).json({ verified: false, error: 'Mainnet RPC unavailable' });
    const root = await read(sig, deadline),
      p = root.parts;
    if (p.length !== 7 || p[0] !== 'IG1M') throw Error('Not a manifest');
    const size = Number(p[2]),
      count = Number(p[1]),
      hash = p[3];
    if (
      !Number.isInteger(size) ||
      size < 1 ||
      size > LIMIT ||
      count !== Math.ceil(size / CHUNK) ||
      !/^[a-f0-9]{64}$/.test(hash) ||
      decode(p[5]).length > 80 ||
      decode(p[6]).length > 64
    )
      throw Error('Invalid manifest');
    const bytes = Buffer.alloc(size),
      seen = new Set();
    let last = p[4];
    for (let i = count - 1; i >= 0; i--) {
      if (seen.has(last)) throw Error('Cycle');
      seen.add(last);
      const c = await read(last, deadline),
        a = c.parts;
      if (c.owner !== root.owner || a.length !== 4 || a[0] !== 'IG1C' || a[1] !== String(i))
        throw Error('Invalid chunk');
      const b = decode(a[3]);
      if (b.length !== Math.min(CHUNK, size - i * CHUNK)) throw Error('Invalid length');
      b.copy(bytes, i * CHUNK);
      last = a[2];
    }
    if (last !== '-' || createHash('sha256').update(bytes).digest('hex') !== hash)
      throw Error('Hash mismatch');
    res.setHeader('Cache-Control', 'public, s-maxage=300');
    return res
      .status(200)
      .json({
        verified: true,
        network: 'solana-mainnet',
        signature: sig,
        size,
        hash,
        verification: 'Full linked chunk chain and SHA-256',
        commitment: 'finalized',
      });
  } catch {
    return res
      .status(422)
      .json({
        verified: false,
        error:
          'Could not verify this engraving. Check the finalized manifest signature and try again. Archival RPC availability may affect verification.',
      });
  }
}

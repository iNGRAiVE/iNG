// Start with a wallet and look for recent manifest candidates. This is a bounded discovery
// tool, not a global archive or proof by itself.

const main = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
const address = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
async function rpc(method, params = []) {
  const r = await fetch(process.env.SOLANA_RPC_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw Error('RPC unavailable');
  const j = await r.json();
  if (j.error) throw Error('RPC rejected request');
  return j.result;
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).end();
  const owner = req.query.owner;
  if (typeof owner !== 'string' || !address.test(owner))
    return res.status(400).json({ error: 'Invalid wallet' });
  try {
    if ((await rpc('getGenesisHash')) !== main) throw Error('Wrong network');
    const rows = await rpc('getSignaturesForAddress', [
      owner,
      { limit: 100, commitment: 'finalized' },
    ]);
    const records = rows
      .filter((x) => !x.err && typeof x.memo === 'string' && /IG[123]M\|/.test(x.memo))
      .map((x) => ({
        signature: x.signature,
        memo: x.memo.slice(0, 1000),
        blockTime: x.blockTime,
      }));
    res
      .status(200)
      .json({
        owner,
        scanned: rows.length,
        records,
        scope: 'recent wallet transactions; verify each record before trusting',
      });
  } catch {
    res.status(503).json({ error: 'Mainnet archive unavailable' });
  }
}

// The network panel should report actual Solana activity, not invented iNGRAiVE usage. Read
// finalized network data and identify the chain before displaying it.

const MAINNET = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
async function rpc(method, params = []) {
  const r = await fetch(process.env.SOLANA_RPC_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(5000),
  });
  const j = await r.json();
  if (!r.ok || j.error || !('result' in j)) throw Error('RPC unavailable: ' + method);
  return j.result;
}
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'GET required' });
  }
  try {
    if (!process.env.SOLANA_RPC_URL) throw Error();
    const [genesis, slot, blockhash, samples] = await Promise.all([
      rpc('getGenesisHash'),
      rpc('getSlot', [{ commitment: 'finalized' }]).catch(() => null),
      rpc('getLatestBlockhash', [{ commitment: 'finalized' }]).catch(() => null),
      rpc('getRecentPerformanceSamples', [1]).catch(() => []),
    ]);
    if (genesis !== MAINNET) throw Error();
    const finalizedSlot = Number.isSafeInteger(slot)
      ? slot
      : Number.isSafeInteger(blockhash?.context?.slot)
        ? blockhash.context.slot
        : null;
    const sample = samples?.[0];
    const blockTime =
      finalizedSlot === null ? null : await rpc('getBlockTime', [finalizedSlot]).catch(() => null);
    res.setHeader('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=15');
    return res
      .status(200)
      .json({
        network: 'solana-mainnet',
        mainnetVerified: true,
        finalizedSlot,
        sampleTps:
          sample?.samplePeriodSecs > 0 && Number.isFinite(sample.numTransactions)
            ? Math.round(sample.numTransactions / sample.samplePeriodSecs)
            : null,
        samplePeriodSeconds: sample?.samplePeriodSecs ?? null,
        blockTime,
        checkedAt: new Date().toISOString(),
        scope: 'Solana network, not iNGRAVE usage',
      });
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    return res
      .status(503)
      .json({ mainnetVerified: false, error: 'Mainnet network data temporarily unavailable' });
  }
}

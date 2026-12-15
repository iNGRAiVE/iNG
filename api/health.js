// Check whether the infrastructure behind iNGRAiVE is reachable. These checks report network
// and provider readiness, not successful user transactions.

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).end();
  const check = async () => {
    try {
      const r = await fetch(process.env.SOLANA_RPC_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getGenesisHash' }),
        signal: AbortSignal.timeout(8000),
      });
      return r.ok && (await r.json()).result === '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
    } catch {
      return false;
    }
  };
  const jup = async () => {
    try {
      const r = await fetch(
        'https://api.jup.ag/swap/v2/order?inputMint=So11111111111111111111111111111111111111112&outputMint=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&amount=1000000',
        {
          headers: { 'x-api-key': process.env.JUPITER_API_KEY },
          signal: AbortSignal.timeout(8000),
        },
      );
      const d = await r.json();
      return r.ok && !!d.outAmount && !d.errorCode;
    } catch {
      return false;
    }
  };
  const [mainnet, jupiter] = await Promise.all([check(), jup()]);
  res
    .status(mainnet ? 200 : 503)
    .json({
      release: 'ghostworld-v5.1',
      artifactSchema: 'ingraive/artifact-v1',
      rawLimit: 65536,
      protocols: ['IG1','IG2','IG3'],
      mainnetRpcVerified: mainnet,
      jupiterQuoteVerified: jupiter,
      heliusKeyConfigured: !!process.env.HELIUS_API_KEY,
      websocketConfigured: !!process.env.SOLANA_WS_URL,
    });
}

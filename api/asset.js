// An engraving can be referenced by a separate digital asset. This endpoint reads indexed asset
// information through Helius without exposing the API key.

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST required' });
  const id = req.body?.id;
  if (typeof id !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(id))
    return res.status(400).json({ error: 'Invalid asset ID' });
  if (!process.env.HELIUS_API_KEY) return res.status(503).json({ error: 'DAS not configured' });
  try {
    const u = new URL('https://mainnet.helius-rpc.com/');
    u.searchParams.set('api-key', process.env.HELIUS_API_KEY);
    const r = await fetch(u, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getAsset', params: { id } }),
      signal: AbortSignal.timeout(12000),
    });
    const d = await r.json();
    if (!r.ok || d.error || !d.result)
      return res.status(404).json({ error: 'Asset unavailable or not indexed' });
    return res.status(200).json(d.result);
  } catch {
    return res.status(502).json({ error: 'DAS unavailable' });
  }
}

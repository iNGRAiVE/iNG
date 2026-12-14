// Asset creation does not guarantee a market. Request a Jupiter route and forward only the
// signed transaction when the user chooses to trade.

const pk = (s) => typeof s === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST required' });
  if (!process.env.JUPITER_API_KEY)
    return res.status(503).json({ error: 'Jupiter not configured' });
  const b = req.body;
  if (!b || JSON.stringify(b).length > 10000)
    return res.status(400).json({ error: 'Invalid request' });
  try {
    let response;
    const headers = {
      'x-api-key': process.env.JUPITER_API_KEY,
      'content-type': 'application/json',
    };
    if (b.action === 'order') {
      if (
        ![b.inputMint, b.outputMint, b.taker].every(pk) ||
        b.inputMint === b.outputMint ||
        typeof b.amount !== 'string' ||
        !/^[1-9][0-9]{0,18}$/.test(b.amount)
      )
        return res.status(400).json({ error: 'Invalid order' });
      const q = new URLSearchParams({
        inputMint: b.inputMint,
        outputMint: b.outputMint,
        amount: b.amount,
        taker: b.taker,
      });
      response = await fetch('https://api.jup.ag/swap/v2/order?' + q, {
        headers,
        signal: AbortSignal.timeout(12000),
      });
    } else if (b.action === 'execute') {
      if (
        typeof b.requestId !== 'string' ||
        b.requestId.length > 128 ||
        typeof b.signedTransaction !== 'string' ||
        b.signedTransaction.length > 3000 ||
        !/^[A-Za-z0-9+/=]+$/.test(b.signedTransaction)
      )
        return res.status(400).json({ error: 'Invalid signed order' });
      response = await fetch('https://api.jup.ag/swap/v2/execute', {
        method: 'POST',
        headers,
        body: JSON.stringify({ signedTransaction: b.signedTransaction, requestId: b.requestId }),
        signal: AbortSignal.timeout(25000),
      });
    } else return res.status(400).json({ error: 'Invalid action' });
    if (!response.ok)
      return res.status(502).json({ error: 'Jupiter request rejected (' + response.status + ')' });
    return res.status(200).json(await response.json());
  } catch {
    return res.status(502).json({ error: 'Jupiter unavailable' });
  }
}

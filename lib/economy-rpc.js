import { chooseBlock, check } from './economy.js'
import { MAINNET } from './genesis.js'
const endpoints = () => [
  ...new Map(
    [
      process.env.SOLANA_RPC_URL,
      'https://api.mainnet-beta.solana.com',
      'https://solana-rpc.publicnode.com',
    ]
      .filter(Boolean)
      .map((u) => [new URL(u).hostname, u]),
  ).values(),
]
async function rpc(url, method, params = []) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: 1, jsonrpc: '2.0', method, params }),
    signal: AbortSignal.timeout(4500),
    redirect: 'error',
  })
  if (!response.ok) throw Error()
  const j = await response.json()
  if (j.error || j.id !== 1 || j.result == null) throw Error()
  return j.result
}
async function probe(url) {
  if ((await rpc(url, 'getGenesisHash')) !== MAINNET) throw Error()
  const slot = await rpc(url, 'getSlot', [{ commitment: 'finalized' }])
  if (!Number.isSafeInteger(slot) || slot <= 0) throw Error()
  return slot
}
export async function blocks() {
  const urls = endpoints(),
    start = Date.now()
  const tips = await Promise.all(
    urls.map(async (url) => {
      try {
        return await probe(url)
      } catch {
        return 0
      }
    }),
  )
  const active = tips.filter(Boolean).sort((a, b) => b - a)
  check(active.length, 'RPCs unavailable')
  const target = active[Math.min(1, active.length - 1)]
  const reads = await Promise.all(
    urls.map(async (url, i) => {
      const row = { provider: i + 1, tip: tips[i] || null, slot: target }
      try {
        if (tips[i] < target) throw Error()
        const b = await rpc(url, 'getBlock', [
          target,
          {
            commitment: 'finalized',
            transactionDetails: 'none',
            rewards: false,
            maxSupportedTransactionVersion: 0,
          },
        ])
        if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(b.blockhash)) throw Error()
        return {
          ...row,
          ok: true,
          hash: b.blockhash,
          elapsedMs: Date.now() - start,
        }
      } catch {
        return { ...row, ok: false }
      }
    }),
  )
  return chooseBlock(reads)
}
export async function failoverRead(method, params) {
  if (
    ![
      'getSlot',
      'getBlockHeight',
      'getBalance',
      'getTransaction',
      'getAccountInfo',
      'getSignatureStatuses',
    ].includes(method)
  )
    throw Error()
  for (const url of endpoints().slice(1)) {
    try {
      await probe(url)
      return await rpc(url, method, params)
    } catch {}
  }
  throw Error()
}

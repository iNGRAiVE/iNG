import { sha, canonical, amount, isId } from './sovereign.js'
import { payments, pk, check, person, mint } from './economy.js'
import { getAssociatedTokenAddressSync as ata } from '@solana/spl-token'
import { Transaction, VersionedTransaction } from '@solana/web3.js'
import { base58 } from './genesis.js'
export async function paymentPlan(s, owner, b) {
  const { kind, reference } = b
  let outputs,
    prior = '0'
  if (kind === 'refund') {
    const o = await s.order(reference, owner)
    check(
      owner === o.seller &&
        !o.pending &&
        BigInt(amount(b.units)) <= BigInt(o.available),
      'Refund exceeds remaining balance, is pending or requires seller',
    )
    outputs = [{ wallet: o.buyer, units: b.units }]
    prior = o.refunded
  } else if (kind === 'payout') {
    const { job, bid } = await s.jobState(reference)
    check(
      job.issuer === owner &&
        bid &&
        (await s.one(
          "SELECT id FROM ec_records WHERE ref=$1 AND kind='accept'",
          [reference],
        )),
      'Requester must accept delivery first',
    )
    outputs = [{ wallet: bid.issuer, units: bid.body.data.price }]
  } else {
    check(
      ['batch', 'split'].includes(kind) &&
        isId(reference) &&
        Array.isArray(b.outputs) &&
        b.outputs.length > 0 &&
        b.outputs.length <= 6,
      'Invalid transfer request',
    )
    outputs = b.outputs.map((x) => ({
      wallet: person(x.wallet),
      units: amount(x.units),
    }))
    check(
      new Set(outputs.map((x) => x.wallet)).size === outputs.length,
      'Duplicate recipient',
    )
  }
  const units = amount(
    String(outputs.reduce((n, x) => n + BigInt(x.units), 0n)),
  )
  const intent = { kind, reference, wallet: owner, outputs, prior, units }
  return { ...intent, memo: 'IG-EC1:' + (await sha(canonical(intent))) }
}
export function signedTransfer(plan, raw) {
  check(typeof raw === 'string' && raw.length < 1700, 'Invalid signed transfer')
  const tx = Transaction.from(Buffer.from(raw, 'base64'))
  const expected = new Transaction({
    recentBlockhash: tx.recentBlockhash,
    feePayer: pk(plan.wallet),
  }).add(...payments(plan.wallet, plan.outputs, plan.memo))
  check(
    tx.serializeMessage().equals(expected.serializeMessage()) &&
      tx.verifySignatures() &&
      tx.signature,
    'The signed transaction differs from the requested payment',
  )
  return tx
}
export async function submit(s, c, owner, b) {
  const p = await paymentPlan(s, owner, b)
  const tx = signedTransfer(p, b.raw),
    sig = base58(tx.signature),
    hash = await sha(tx.serializeMessage())
  check(
    (await c.isBlockhashValid(tx.recentBlockhash, { commitment: 'confirmed' }))
      .value,
    'Transaction expired',
  )
  const r = await s.one(
    'INSERT INTO ec_transfers(id,kind,reference,wallet,outputs,units,prior,sig,msg_hash) VALUES(gen_random_uuid(),$1,$2,$3,$4::jsonb,$5,$6,$7,$8) RETURNING id',
    [
      p.kind,
      p.reference,
      owner,
      JSON.stringify(p.outputs),
      p.units,
      p.prior,
      sig,
      hash,
    ],
  )
  try {
    await c.sendRawTransaction(tx.serialize(), {
      skipPreflight: false,
      preflightCommitment: 'confirmed',
      maxRetries: 2,
    })
  } catch {
    return {
      ...r,
      sig,
      state: 'unknown',
      notice: 'Check this signature before attempting another transfer.',
    }
  }
  return { ...r, sig, state: 'submitted' }
}
export async function reconcile(s, c, owner, id) {
  const r = await s.one(
    'SELECT * FROM ec_transfers WHERE id=$1 AND wallet=$2',
    [id, owner],
  )
  check(r, 'Unknown transfer for this wallet')
  if (!r.confirmed_at) {
    const tx = await c.getTransaction(r.sig, {
      commitment: 'finalized',
      maxSupportedTransactionVersion: 0,
    })
    if (!tx?.meta) return { id, sig: r.sig, state: 'unconfirmed' }
    check(
      tx.transaction.signatures[0] === r.sig &&
        (await sha(tx.transaction.message.serialize())) === r.msg_hash,
      'Finalized message mismatch',
    )
    if (tx.meta.err) {
      await s.one(
        'DELETE FROM ec_transfers WHERE id=$1 AND confirmed_at IS NULL RETURNING id',
        [id],
      )
      return { id, sig: r.sig, state: 'failed' }
    }
    const keys = tx.transaction.message.accountKeys
    for (const x of r.outputs) {
      const index = keys.findIndex((k) => k.equals(ata(mint, pk(x.wallet))))
      const units = (list) =>
        BigInt(
          list?.find(
            (v) =>
              v.accountIndex === index &&
              v.mint === mint.toString() &&
              v.owner === x.wallet,
          )?.uiTokenAmount.amount || '0',
        )
      check(
        index >= 0 &&
          units(tx.meta.postTokenBalances) - units(tx.meta.preTokenBalances) ===
            BigInt(x.units),
        'Final balance verification failed',
      )
    }
    await s.one(
      'UPDATE ec_transfers SET confirmed_at=now(),slot=$2 WHERE id=$1 RETURNING id',
      [id, tx.slot],
    )
    r.slot = tx.slot
  }
  return {
    id,
    sig: r.sig,
    state: 'finalized',
    slot: r.slot,
    reference: r.reference,
    receipts: r.outputs.map((x, i) => ({
      ...x,
      index: i,
      reference: id + '/' + i,
    })),
  }
}
// Request just the account prefix needed for balance comparisons. Preserve
// the validator's error value even when optional response fields change.
async function simulationRead(endpoint, method, params) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      redirect: 'error',
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: AbortSignal.timeout(7500),
    })
    check(response.ok, 'RPC unavailable during ' + method)
    const data = await response.json()
    if (data.error?.code === -32016 && attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 450 * (attempt + 1)))
      continue
    }
    check(
      data.id === 1 &&
        !data.error &&
        Number.isSafeInteger(data.result?.context?.slot) &&
        Object.hasOwn(data.result, 'value'),
      'RPC rejected ' + method + ' at the selected slot. Refresh and retry.',
    )
    return data.result
  }
}
export async function inspect(c, raw) {
  let stage = 'decoding the transaction'
  try {
    return await simulate(c, raw, (name) => {
      stage = name
    })
  } catch (e) {
    if (
      e instanceof RangeError &&
      !/buffer|offset|out of range/i.test(e.message)
    )
      throw e
    throw new RangeError(
      'Preflight failed while ' +
        stage +
        '. Use a current base64 Solana transaction.',
    )
  }
}
async function simulate(c, raw, stage) {
  check(
    typeof raw === 'string' && raw.length <= 1650,
    'Use a base64 Solana transaction',
  )
  const bytes = Buffer.from(raw, 'base64')
  check(
    bytes.toString('base64') === raw && bytes.length > 64,
    'Invalid base64 transaction',
  )
  check(bytes.length <= 1232, 'Packet exceeds Solana limit')
  const tx = VersionedTransaction.deserialize(bytes),
    m = tx.message
  check(m.addressTableLookups.length <= 6, 'Too many lookup tables')
  stage('resolving lookup tables')
  const tables = await Promise.all(
    m.addressTableLookups.map(
      async (t) =>
        (
          await c.getAddressLookupTable(t.accountKey, {
            commitment: 'confirmed',
          })
        ).value,
    ),
  )
  check(tables.every(Boolean), 'Lookup table unavailable')
  const keys = m.getAccountKeys({ addressLookupTableAccounts: tables }),
    writable = Array.from({ length: keys.length }, (_, i) => i)
      .filter((i) => m.isAccountWritable(i))
      .map((i) => keys.get(i))
  check(
    writable.length > 0 && writable.length <= 32,
    'Use up to 32 writable accounts',
  )
  const addresses = writable.map(String)
  const read = (method, params) => simulationRead(c.rpcEndpoint, method, params)
  stage('loading account balances and fees')
  const [before, fee] = await Promise.all([
    read('getMultipleAccounts', [
      addresses,
      {
        commitment: 'confirmed',
        encoding: 'base64',
        dataSlice: { offset: 0, length: 165 },
      },
    ]),
    read('getFeeForMessage', [
      Buffer.from(m.serialize()).toString('base64'),
      { commitment: 'confirmed' },
    ]),
  ])
  check(
    Array.isArray(before.value) && before.value.length === addresses.length,
    'Incomplete preflight balances',
  )
  check(
    fee.value === null || Number.isSafeInteger(fee.value),
    'Invalid fee response',
  )
  stage('simulating the message')
  const r = await read('simulateTransaction', [
    raw,
    {
      encoding: 'base64',
      sigVerify: false,
      commitment: 'confirmed',
      minContextSlot: before.context.slot,
      accounts: { encoding: 'base64', addresses },
    },
  ])
  check(
    r.value &&
      Object.hasOwn(r.value, 'err') &&
      r.context.slot >= before.context.slot,
    'Invalid simulation response',
  )
  stage('reading simulation balances')
  const balance = (a) => {
    if (!a) return { lamports: 0 }
    const data = Array.isArray(a.data)
      ? Buffer.from(a.data[0], 'base64')
      : a.data
    const result = { lamports: a.lamports }
    if (
      [
        'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
        'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
      ].includes(String(a.owner)) &&
      data.length >= 165
    ) {
      result.mint = String(pk(data.subarray(0, 32)))
      result.tokenUnits = data.readBigUInt64LE(64).toString()
    }
    return result
  }
  const programs = m.compiledInstructions.map((ix) =>
    keys.get(ix.programIdIndex).toBase58(),
  )
  return {
    ok: r.value.err === null && fee.value !== null,
    error: r.value.err ?? (fee.value === null ? 'ExpiredBlockhash' : null),
    feeLamports: fee.value,
    units: r.value.unitsConsumed,
    programs,
    slot: r.context.slot,
    startingSlot: before.context.slot,
    messageHash: await sha(m.serialize()),
    accounts: writable.map((k, i) => ({
      address: String(k),
      before: balance(before.value[i]),
      after: r.value.accounts ? balance(r.value.accounts[i]) : 'unavailable',
    })),
    logs: r.value.logs?.slice(-8),
  }
}

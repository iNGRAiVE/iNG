import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Transaction,
  Keypair,
  VersionedTransaction,
  TransactionMessage,
} from '@solana/web3.js'
import { ed25519 } from '@noble/curves/ed25519'
import { nonce, sha, te, hex, canonical } from '../lib/sovereign.js'
import {
  passChallenge,
  allocations,
  money,
  dollars,
  sharedVault,
  sharedTransfer,
  payments,
  pk,
  memo,
  eventMessage,
  verifyEvent,
  validateRecord,
  chooseBlock,
  receiptWindow,
  storagePlan,
  checkUse,
  requestMessage,
} from '../lib/economy.js'
import {
  paymentPlan,
  inspect,
  signedTransfer,
  reconcile,
} from '../lib/economy-pay.js'
import { allowance } from '../lib/economy-limit.js'
import * as sq from '@sqds/multisig'
import { getAssociatedTokenAddressSync as ata } from '@solana/spl-token'
import { mint } from '../lib/economy.js'
const keys = Array.from({ length: 8 }, () => Keypair.generate()),
  [a, b, c, d, e, f, g, h] = keys.map((k) => String(k.publicKey)),
  id = crypto.randomUUID()
const sign = (k, s) =>
  hex(ed25519.sign(te.encode(s), keys[k].secretKey.slice(0, 32)))
test('Exact USDC arithmetic and caps', () => {
  assert.equal(dollars('0.000001'), '1')
  assert.equal(money('10000000'), '10 USDC')
  for (const bad of ['1e3', '0.00000001', '1000.000001', '0', '-1', ' 5'])
    assert.throws(() => dollars(bad))
})
test('Bounded atomic batch fits a Solana packet and rejects duplicates', () => {
  const rows = allocations(
    '',
    [b, c, d, e, f, g].map((w) => w + ' 1').join('\n'),
    false,
  )
  const tx = new Transaction({ recentBlockhash: h, feePayer: pk(a) }).add(
    ...payments(a, rows, 'IG-EC1:' + nonce()),
  )
  tx.sign(keys[0])
  assert.ok(tx.serialize().length <= 1232)
  assert.throws(() => allocations('', b + ' 1\n' + b + ' 1', false))
  assert.throws(() => payments(a, [{ wallet: a, units: '2' }], 'memo'))
})
test('Splits conserve every unit and reject dust', () => {
  assert.deepEqual(
    allocations('0.000003', b + ' 5000\n' + c + ' 5000', true).map(
      (x) => x.units,
    ),
    ['1', '2'],
  )
  assert.throws(() => allocations('1', b + ' 9999', true))
  assert.throws(() =>
    allocations('0.000001', b + ' 5000\n' + c + ' 5000', true),
  )
})
test('Payment message binds all destinations, units, kind and memo', async () => {
  const o = {
    kind: 'batch',
    reference: id,
    outputs: [{ wallet: b, units: '50000' }],
  }
  const plan = await paymentPlan(null, a, o)
  const tx = new Transaction({ feePayer: pk(a), recentBlockhash: h }).add(
    ...payments(a, plan.outputs, plan.memo),
  )
  tx.sign(keys[0])
  const raw = tx.serialize().toString('base64')
  assert.ok(signedTransfer(plan, raw))
  assert.throws(() =>
    signedTransfer({ ...plan, outputs: [{ wallet: c, units: '50000' }] }, raw),
  )
  assert.throws(() => signedTransfer({ ...plan, memo: 'other' }, raw))
})
test('Refunds cannot pay a third party, exceed the remainder or overlap', async () => {
  const order = {
      buyer: b,
      seller: a,
      available: '30',
      refunded: '70',
      pending: false,
    },
    s = { order: async () => order },
    p = {
      kind: 'refund',
      reference: id,
      units: '30',
      outputs: [{ wallet: c, units: '30' }],
    }
  assert.deepEqual((await paymentPlan(s, a, p)).outputs, [
    { wallet: b, units: '30' },
  ])
  await assert.rejects(paymentPlan(s, a, { ...p, units: '31' }))
  await assert.rejects(paymentPlan(s, b, p))
  order.pending = true
  await assert.rejects(paymentPlan(s, a, p))
})
test('Finalization checks actual recipient balances and the signed message', async () => {
  const message = new Transaction({ feePayer: pk(a), recentBlockhash: h })
    .add(...payments(a, [{ wallet: b, units: '30' }], 'msg'))
    .compileMessage()
  const state = {
      sig: 'sig',
      msg_hash: await sha(message.serialize()),
      outputs: [{ wallet: b, units: '30' }],
    },
    s = { one: async () => state }
  const balance = {
    accountIndex: message.accountKeys.findIndex((x) =>
      x.equals(ata(mint, pk(b))),
    ),
    owner: b,
    mint: String(mint),
    uiTokenAmount: { amount: '29' },
  }
  const rpc = {
    getTransaction: async () => ({
      slot: 123,
      transaction: { message, signatures: ['sig'] },
      meta: { err: null, postTokenBalances: [balance] },
    }),
  }
  await assert.rejects(reconcile(s, rpc, a, id))
  balance.uiTokenAmount.amount = '30'
  assert.equal((await reconcile(s, rpc, a, id)).state, 'finalized')
})
test('SPL shared fund requires the specified signer set', () => {
  const { vault } = sharedVault(a, [a, b, c], 2, 4000000, '50', nonce())
  assert.throws(() => sharedVault(a, [a, a], 2, 500, '50', nonce()))
  const tx = sharedTransfer({
    vault,
    members: [a, b],
    recipient: c,
    units: '50',
    reference: nonce(),
    blockhash: h,
  })
  tx.partialSign(keys[0])
  assert.equal(tx.verifySignatures(), false)
  assert.equal(tx.verifySignatures(false), true)
  tx.partialSign(keys[1])
  assert.equal(tx.verifySignatures(), true)
})
test('Squads one-time limit requires external authority, correct program and member', async () => {
  const [data] = sq.accounts.Multisig.fromArgs({
    createKey: pk(a),
    configAuthority: pk(a),
    threshold: 2,
    timeLock: 0,
    transactionIndex: 0,
    staleTransactionIndex: 0,
    rentCollector: null,
    bump: 1,
    members: [{ key: pk(b), permissions: { mask: 7 } }],
  }).serialize()
  const info = { owner: sq.PROGRAM_ID, data },
    rpc = { getAccountInfo: async () => info },
    params = { multisig: c, member: b, recipient: d, amount: '2.4' }
  assert.equal((await allowance(rpc, a, 'create', params)).cap, '2.4 USDC')
  await assert.rejects(allowance(rpc, b, 'create', params))
  await assert.rejects(allowance(rpc, a, 'create', { ...params, member: e }))
  info.owner = pk(f)
  await assert.rejects(allowance(rpc, a, 'create', params))
})
test('Signed job evidence cannot be relabelled or backdated', async () => {
  const body = {
    issuer: a,
    at: Date.now(),
    nonce: nonce(),
    kind: 'job',
    data: {
      budget: '50',
      task: 'Render',
      criteria: 'PNG',
      deadline: Date.now() + 60000,
    },
  }
  const msg = eventMessage(validateRecord(body)),
    r = { body, id: await sha(msg), signature: sign(0, msg) }
  assert.ok(await verifyEvent(r))
  body.data.task = 'Replaced'
  assert.ok(!(await verifyEvent(r)))
  assert.throws(() => validateRecord({ ...body, at: body.at - 600000 }))
})
test('Pass expires 24 hours after payment and stops on refund', () => {
  const order = { buyer: a, seller: b, paid_at: new Date(), signature: 'tx' }
  assert.ok(receiptWindow(order) > Date.now())
  assert.throws(() => receiptWindow(order, Date.now() + 86400000))
  assert.throws(() => receiptWindow({ ...order, refunded: true }))
})
test('Read key checks scope, expiration, issuer key, nonce and revocation', () => {
  const g = {
      body: {
        kind: 'grant',
        data: { scope: 'meter', key: b, expires: Date.now() + 50000 },
      },
      id: nonce(),
    },
    r = { grant: g.id, nonce: nonce(), scope: 'meter', at: Date.now() }
  const sig = sign(1, requestMessage(r))
  checkUse(g, r, sig)
  assert.throws(() => checkUse(g, { ...r, nonce: nonce() }, sig))
  assert.throws(() => checkUse(g, { ...r, scope: 'access' }, sig))
  assert.throws(() => checkUse({ ...g, revoked: true }, r, sig))
  assert.throws(() => checkUse(g, r, sig, Date.now() + 51000))
})
test('IG3 cost boundary and live fee scaling', () => {
  assert.equal(storagePlan(640, 5000).direct.baseFeeLamports, 15000)
  assert.ok(storagePlan(65536, 5000).direct)
  assert.equal(storagePlan(65537, 5000).direct, null)
  assert.throws(() => storagePlan(0, 5000))
})
test('Quorum counts votes on exactly the same slot', () => {
  const r = { ok: true, slot: 55, hash: a },
    bad = { ...r, ok: false }
  assert.equal(chooseBlock([r, r, bad]).state, 'quorum')
  assert.equal(chooseBlock([r, { ...r, slot: 56 }, bad]).state, 'partial')
  assert.equal(chooseBlock([r, { ...r, hash: b }, bad]).state, 'disagreement')
})
test('Preflight handles legacy and v0, RPC slot skew, null accounts and validator errors without submitting', async (t) => {
  const m = new TransactionMessage({
    payerKey: pk(a),
    recentBlockhash: h,
    instructions: [memo('inspect')],
  })
  const rpc = { rpcEndpoint: 'https://rpc.invalid' }
  let err = null,
    skew = true
  const methods = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(url, rpc.rpcEndpoint)
    const { method, params } = JSON.parse(opts.body)
    methods.push(method)
    const response = (value, slot = 20) =>
      Response.json({ id: 1, result: { context: { slot }, value } })
    if (method === 'getMultipleAccounts')
      return response([{ data: ['', 'base64'], lamports: 12345 }])
    if (method === 'getFeeForMessage') return response(5000)
    assert.equal(method, 'simulateTransaction')
    assert.equal(params[1].minContextSlot, 20)
    if (skew) {
      skew = false
      return Response.json({ id: 1, error: { code: -32016 } })
    }
    return response(
      {
        err,
        accounts: err ? [null] : [{ data: ['', 'base64'], lamports: 7345 }],
        fee: err ? null : 5000,
      },
      23,
    )
  })
  for (const msg of [m.compileToLegacyMessage(), m.compileToV0Message()]) {
    const raw = Buffer.from(new VersionedTransaction(msg).serialize()).toString(
      'base64',
    )
    assert.equal((await inspect(rpc, raw)).accounts[0].after.lamports, 7345)
    err = 'InvalidAccountForFee'
    const fail = await inspect(rpc, raw)
    assert.equal(fail.error, err)
    assert.equal(fail.ok, false)
    err = null
  }
  assert.equal(methods.filter((x) => x === 'simulateTransaction').length, 5)
  await assert.rejects(inspect(rpc, 'not-base64'))
})
test('Pass challenges bind a single order, origin, signer and fresh nonce', () => {
  const proof = {
    wallet: a,
    order: id,
    nonce: nonce(),
    audience: 'https://example.org',
    at: Date.now(),
  }
  const msg = passChallenge(proof)
  for (const k of [
    { wallet: b },
    { order: crypto.randomUUID() },
    { nonce: nonce() },
    { audience: 'https://example.io' },
  ])
    assert.notEqual(msg, passChallenge({ ...proof, ...k }))
  assert.throws(() => passChallenge(proof, proof.at + 120000))
})

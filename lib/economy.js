import {
  PublicKey,
  Transaction,
  TransactionInstruction,
  SystemProgram,
  Keypair,
} from '@solana/web3.js'
import {
  getAssociatedTokenAddressSync as ata,
  createAssociatedTokenAccountIdempotentInstruction as createAta,
  createTransferCheckedInstruction as transfer,
  createInitializeMultisigInstruction,
  TOKEN_PROGRAM_ID,
  MULTISIG_SIZE,
} from '@solana/spl-token'
import { Buffer } from 'buffer'
import { canonical, USDC, isHash, isId, amount, sha, te } from './sovereign.js'
import { ed25519 } from '@noble/curves/ed25519'
import { layout } from './ig3.js'
export const pk = (k) => new PublicKey(k),
  mint = pk(USDC),
  memoProgram = pk('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr')
export function check(ok, reason) {
  if (!ok) throw new RangeError(reason)
}
export function person(s) {
  check(
    typeof s === 'string' &&
      pk(s).toBase58() === s &&
      PublicKey.isOnCurve(pk(s).toBytes()) &&
      !pk(s).equals(PublicKey.default),
    'Valid signer wallet required',
  )
  return s
}
export function dollars(s) {
  check(
    typeof s === 'string' && /^(0|[1-9]\d{0,3})(\.\d{1,6})?$/.test(s),
    'Use a USDC amount with up to six decimal places',
  )
  const [a, b = ''] = s.split('.')
  return amount(String(BigInt(a) * 1000000n + BigInt(b.padEnd(6, '0'))))
}
export const money = (n) =>
  (Number(n) / 1e6).toFixed(6).replace(/\.?0+$/, '') + ' USDC'
export function allocations(total, lines, percent) {
  const rows = lines
    .trim()
    .split(/\n/)
    .map((x) => x.trim().split(/[\s,]+/))
  check(
    rows.length >= 1 &&
      rows.length <= 6 &&
      new Set(rows.map((r) => r[0])).size === rows.length,
    'Use 1 to 6 distinct recipients',
  )
  const sum = percent ? BigInt(dollars(total)) : 0n
  let assigned = 0n,
    weights = 0
  const outputs = rows.map(([wallet, value, ...extra], i) => {
    person(wallet)
    check(!extra.length && value, 'Use wallet and amount per line')
    let n
    if (percent) {
      check(
        /^\d{1,5}$/.test(value) && +value > 0 && +value <= 10000,
        'Weights must be positive basis points',
      )
      weights += +value
      n =
        i === rows.length - 1 ? sum - assigned : (sum * BigInt(value)) / 10000n
    } else n = BigInt(dollars(value))
    check(n > 0n, 'Each transfer must be at least one micro-USDC')
    assigned += n
    return { wallet, units: String(n) }
  })
  check(
    !percent || weights === 10000,
    'Weights must sum to 10,000 basis points',
  )
  amount(String(assigned))
  return outputs
}
export const memo = (s) =>
  new TransactionInstruction({
    programId: memoProgram,
    keys: [],
    data: Buffer.from(s),
  })
export function payments(
  payer,
  rows,
  reference,
  authority = payer,
  signers = [],
) {
  const pay = pk(payer),
    src = ata(mint, pk(authority), true)
  check(
    rows.length > 0 && rows.length <= 6 && reference.length < 240,
    'Invalid payment plan',
  )
  return [
    ...rows.flatMap(({ wallet, units }) => {
      const dst = ata(mint, pk(person(wallet)))
      check(!dst.equals(src), 'Self transfer')
      return [
        createAta(pay, dst, pk(wallet), mint),
        transfer(
          src,
          mint,
          dst,
          pk(authority),
          BigInt(amount(units)),
          6,
          signers.map(pk),
        ),
      ]
    }),
    memo(reference),
  ]
}
export function sharedVault(owner, members, threshold, rent, units, terms) {
  check(
    members.length >= 2 &&
      members.length <= 5 &&
      members.includes(owner) &&
      new Set(members.map(person)).size === members.length &&
      Number.isInteger(threshold) &&
      threshold >= 2 &&
      threshold <= members.length,
    'Use 2–5 distinct signers including your wallet, with a valid threshold',
  )
  const key = Keypair.generate(),
    vault = key.publicKey,
    payer = pk(owner),
    dst = ata(mint, vault)
  const instructions = [
    SystemProgram.createAccount({
      fromPubkey: payer,
      newAccountPubkey: vault,
      space: MULTISIG_SIZE,
      lamports: rent,
      programId: TOKEN_PROGRAM_ID,
    }),
    createInitializeMultisigInstruction(vault, members.map(pk), threshold),
    createAta(payer, dst, vault, mint),
    transfer(ata(mint, payer), mint, dst, payer, BigInt(amount(units)), 6),
    memo('IG-VAULT:' + terms),
  ]
  return { key, vault: vault.toBase58(), instructions }
}
export function sharedTransfer(p) {
  const { vault, members, recipient, units, reference, blockhash } = p
  check(
    isHash(reference) &&
      new Set(members.map(person)).size === members.length &&
      members.length >= 2,
    'Invalid proposal',
  )
  const tx = new Transaction({
    feePayer: pk(members[0]),
    recentBlockhash: blockhash,
  })
  return tx.add(
    ...payments(
      members[0],
      [{ wallet: recipient, units }],
      'IG-QUORUM:' + reference,
      vault,
      members,
    ),
  )
}
export function eventMessage(body) {
  return (
    'iNGRAiVE_ | SOVEREIGN ECONOMY v1\nwww.ingraive.tech / solana-mainnet\n' +
    canonical(body) +
    '\nSigned record only. No wallet transfer.'
  )
}
export function valid(wallet, message, signature) {
  try {
    return (
      /^[0-9a-f]{128}$/.test(signature) &&
      ed25519.verify(
        Buffer.from(signature, 'hex'),
        te.encode(message),
        pk(wallet).toBytes(),
        { zip215: false },
      )
    )
  } catch {
    return false
  }
}
export async function verifyEvent(e) {
  return (
    e?.id === (await sha(eventMessage(e.body))) &&
    valid(e.body.issuer, eventMessage(e.body), e.signature)
  )
}
export function storagePlan(size, fee) {
  check(
    Number.isSafeInteger(size) &&
      size > 0 &&
      size <= 67108864 &&
      Number.isSafeInteger(fee) &&
      fee > 0,
    'Invalid file size or fee',
  )
  const direct = size <= 65536 ? layout(size) : null
  return {
    bytes: size,
    direct: direct && { ...direct, baseFeeLamports: fee * direct.total },
    anchor: { total: 1, baseFeeLamports: fee },
    unitFeeLamports: fee,
  }
}
export function timeBound(ts, at, maxDays = 30) {
  check(
    Number.isSafeInteger(ts) && ts > at && ts <= at + maxDays * 86400000,
    'Expiry outside permitted window',
  )
  return ts
}
export function validateRecord(a, now = Date.now()) {
  const { issuer, at, nonce, kind, data: d } = a
  person(issuer)
  check(
    isHash(nonce) &&
      Number.isSafeInteger(at) &&
      Math.abs(now - at) <= 300000 &&
      d &&
      typeof d === 'object' &&
      !Array.isArray(d),
    'Invalid or stale record',
  )
  const label = (s, n) =>
    check(
      typeof s === 'string' &&
        s.trim() &&
        s.length <= n &&
        !/[\x00-\x1f]/.test(s),
      'Invalid or missing record text',
    )
  const hash = (x) => check(isHash(x), 'Expected SHA-256 identifier')
  const uuid = (x) => check(isId(x), 'Invalid order or listing ID')
  switch (kind) {
    case 'attest':
      hash(d.agent)
      label(d.claim, 400)
      timeBound(d.expires, now, 365)
      break
    case 'revoke':
      hash(d.target)
      label(d.reason, 140)
      break
    case 'rotate':
      hash(d.agent)
      hash(d.replacement)
      check(d.agent !== d.replacement, 'Choose a different agent')
      break
    case 'license':
      uuid(d.service)
      hash(d.digest)
      label(d.terms, 800)
      break
    case 'job':
      check(!('job' in d), 'Unexpected job reference')
      label(d.task, 400)
      label(d.criteria, 300)
      amount(d.budget)
      timeBound(d.deadline, now)
      break
    case 'bid':
      hash(d.job)
      amount(d.price)
      label(d.offer, 200)
      break
    case 'award':
      hash(d.job)
      hash(d.bid)
      break
    case 'delivery':
      hash(d.job)
      hash(d.digest)
      label(d.location, 300)
      check(/^https:\/\//.test(d.location), 'Use an HTTPS reference')
      break
    case 'accept':
      hash(d.job)
      hash(d.delivery)
      break
    case 'grant':
      uuid(d.order)
      uuid(d.service)
      person(d.key)
      timeBound(d.expires, now, 1)
      check(
        ['access', 'meter'].includes(d.scope) &&
          Number.isInteger(d.calls) &&
          d.calls >= 1 &&
          d.calls <= 100,
        'Use 1–100 calls',
      )
      break
    case 'vault':
      person(d.vault)
      person(d.seller)
      person(d.mediator)
      check(
        new Set([issuer, d.seller, d.mediator]).size === 3,
        'Three different signers required',
      )
      amount(d.units)
      label(d.terms, 400)
      timeBound(d.deadline, now)
      break
    case 'proof':
      hash(d.agreement)
      hash(d.digest)
      break
    default:
      throw new RangeError('Unknown record type')
  }
  return a
}
export const requestMessage = (x) =>
  'iNGRAiVE_ / SERVICE REQUEST v1\n' + canonical(x)
export function checkUse(g, r, sig, now = Date.now()) {
  const d = g.body.data
  check(
    g.body.kind === 'grant' &&
      !g.revoked &&
      d.expires > now &&
      r.grant === g.id &&
      isHash(r.nonce) &&
      Number.isSafeInteger(r.at) &&
      Math.abs(now - r.at) < 120000 &&
      r.scope === d.scope &&
      valid(d.key, requestMessage(r), sig),
    'Session invalid, expired or revoked',
  )
}
export function passChallenge(p, now = Date.now()) {
  check(
    isId(p?.order) &&
      isHash(p.nonce) &&
      Number.isSafeInteger(p.at) &&
      Math.abs(p.at - now) < 120000 &&
      typeof p.audience === 'string' &&
      /^https:\/\/[a-z0-9.-]{1,160}$/.test(p.audience),
    'Invalid or expired wallet challenge',
  )
  person(p.wallet)
  return (
    'iNGRAiVE_ | ACCESS PASSES_\nRead access verification only. No payment.\n' +
    canonical({
      at: p.at,
      audience: p.audience,
      nonce: p.nonce,
      order: p.order,
      wallet: p.wallet,
    })
  )
}
export function receiptWindow(order, now = Date.now()) {
  check(
    order?.paid_at && order.signature && order.buyer !== order.seller,
    'Finalized archive order required',
  )
  const expires = new Date(order.paid_at).getTime() + 86400000
  check(expires > now && !order.refunded, 'Pass expired or refunded')
  return expires
}
export function chooseBlock(readings) {
  const good = readings.filter(
    (x) => x.ok && x.hash && x.slot === readings[0].slot,
  )
  const groups = new Map()
  for (const r of good) groups.set(r.hash, (groups.get(r.hash) || 0) + 1)
  const match = [...groups].find(([, count]) => count > readings.length / 2)
  return {
    state: match
      ? 'quorum'
      : groups.size > 1
        ? 'disagreement'
        : good.length
          ? 'partial'
          : 'unavailable',
    hash: match?.[0] || null,
    readings,
  }
}
export const seriesMessage = (owner, series, key) =>
  'iNGRAiVE_ | Encrypted checkpoints only. No spending.\n' +
  canonical({ owner, series, key })
export const checkpointMessage = (m) =>
  'iNGRAiVE_ | Checkpoint v1\n' + canonical(m)

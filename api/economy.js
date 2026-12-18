import { db, session, origin, limit } from '../lib/mnemosyne.js'
import { mainnet } from './terminal.js'
import { storage, schema } from '../lib/economy-store.js'
import { blocks } from '../lib/economy-rpc.js'
import { inspect, paymentPlan, submit, reconcile } from '../lib/economy-pay.js'
import {
  passChallenge,
  valid,
  check,
  verifyEvent,
  storagePlan,
  memo,
  pk,
} from '../lib/economy.js'
import { verifyProof } from '../lib/privacy-sdk.js'
import { isHash, isId, USDC, sha, actionMessage } from '../lib/sovereign.js'
import { TransactionMessage } from '@solana/web3.js'
import { computeStatus } from '../lib/sovereign-remote-server.js'
export const config = { maxDuration: 60 }
const q = (sql, p = []) => db().query(sql, p),
  s = storage(q)
let init
function ready() {
  return (init ??= schema
    .reduce((p, sql) => p.then(() => q(sql)), Promise.resolve())
    .catch((e) => {
      init = null
      throw e
    }))
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('Vary', 'Cookie')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  const b = req.body || {},
    read = req.method === 'GET',
    op = read ? req.query.op || 'health' : b.op,
    id = read ? req.query.id : b.id
  const json = (x) => res.status(200).json(x)
  try {
    if (!read && req.method !== 'POST')
      return res.status(405).json({ error: 'GET or POST required' })
    check(JSON.stringify(b).length < 320000, 'Request too large')
    await ready()
    if (read && op === 'health') {
      const c = await mainnet(),
        totals = await s.one(
          'SELECT (SELECT count(*)::int FROM ec_records WHERE NOT private) AS published,(SELECT count(*)::int FROM ec_transfers WHERE confirmed_at IS NOT NULL) AS finalized',
        )
      return json({
        network: 'solana-mainnet',
        slot: await c.getSlot('finalized'),
        database: 'connected',
        ...totals,
        tee: computeStatus().tee.configured,
        version: '1.0',
      })
    }
    if (read && op === 'feed') {
      const rows = await q(
        "SELECT id,body,signature,created_at,EXISTS(SELECT FROM ec_records x WHERE x.ref=ec_records.id AND x.kind='revoke') AS revoked FROM ec_records WHERE NOT private AND ($1='' OR id=$1 OR ref=$1 OR issuer=$1) AND ($2='' OR kind=$2) ORDER BY created_at DESC LIMIT 60",
        [
          String(req.query.q || '').slice(0, 96),
          String(req.query.kind || '').slice(0, 20),
        ],
      )
      return json({
        records: await Promise.all(
          rows.map(async (x) => ({ ...x, verified: await verifyEvent(x) })),
        ),
      })
    }
    if (read && op === 'passport') return json(await s.passport(id))
    if (read && op === 'trace') {
      check(isHash(id) || isId(id), 'Use an operation ID')
      const event = isHash(id) ? await s.find(id) : null
      check(!event?.private, 'Private reference')
      const ref = event?.ref || id
      const records = await q(
        'SELECT id,body,signature,created_at FROM ec_records WHERE NOT private AND (id=$1 OR ref=$1 OR ref=$2 OR ref IN (SELECT id FROM ec_records WHERE ref=$1 AND NOT private)) ORDER BY created_at LIMIT 120',
        [ref, id],
      )
      const payouts = await q(
        "SELECT id,sig,slot,units,outputs,confirmed_at FROM ec_transfers WHERE kind='payout' AND reference=$1 AND confirmed_at IS NOT NULL",
        [ref],
      )
      const receipts = isHash(id)
        ? await q(
            'SELECT r.id,r.agent,r.action,r.proof,a.public_key FROM sg_receipts r JOIN sg_agents a ON a.id=r.agent WHERE r.id=$1',
            [id],
          )
        : []
      for (const r of receipts) {
        const msg = actionMessage(r.action)
        r.verified =
          (await sha(msg)) === r.id && verifyProof(msg, r.proof, r.public_key)
      }
      return json({
        ref,
        records: await Promise.all(
          records.map(async (x) => ({ ...x, verified: await verifyEvent(x) })),
        ),
        payouts,
        receipts,
      })
    }
    if (read && op === 'quorum') {
      check(await limit(req), 'Rate limit')
      return json(await blocks())
    }
    if (read && op === 'plan') {
      const c = await mainnet(),
        bh = await c.getLatestBlockhash('confirmed')
      const m = new TransactionMessage({
        payerKey: pk(USDC),
        recentBlockhash: bh.blockhash,
        instructions: [memo('IG3')],
      }).compileToV0Message()
      const fee = (await c.getFeeForMessage(m, 'confirmed')).value
      return json(storagePlan(Number(req.query.size), fee))
    }
    if (!read) {
      check(await limit(req), 'Hourly request limit')
      if (op === 'simulate') return json(await inspect(await mainnet(), b.raw))
      if (op === 'verifyPass') {
        const proof = b.proof,
          message = passChallenge(proof)
        check(
          valid(proof.wallet, message, b.signature),
          'Invalid access signature',
        )
        const pass = await s.pass(proof.order, proof.wallet)
        return json({
          ...pass,
          verified: true,
          audience: proof.audience,
          nonce: proof.nonce,
        })
      }
      if (op === 'use') return json(await s.use(b.request, b.signature))
    }
    const owner = await session(req)
    if (!owner)
      return res.status(401).json({ error: 'Connect Phantom on ingraive.tech' })
    if (read) {
      if (op === 'mine')
        return json({
          orders: await q(
            'SELECT id,buyer,seller,price,signature,paid_at,service FROM rc_orders WHERE paid_at IS NOT NULL AND (buyer=$1 OR seller=$1) UNION ALL SELECT id,buyer,seller,price,payment_sig,paid_at,NULL FROM sg_orders WHERE paid_at IS NOT NULL AND (buyer=$1 OR seller=$1) ORDER BY paid_at DESC LIMIT 40',
            [owner],
          ),
          transfers: await q(
            'SELECT id,reference,kind,outputs,sig,slot,confirmed_at,created_at FROM ec_transfers WHERE wallet=$1 ORDER BY created_at DESC LIMIT 40',
            [owner],
          ),
          grants: await q(
            'SELECT r.id,r.body,r.signature,a.calls,a.expires,a.revoked FROM ec_records r JOIN ec_access a ON r.id=a.grant_id WHERE r.issuer=$1 ORDER BY r.created_at DESC LIMIT 30',
            [owner],
          ),
          checkpoints: await q(
            'SELECT id,series,seq,created_at FROM ec_snapshots WHERE owner=$1 ORDER BY created_at DESC LIMIT 100',
            [owner],
          ),
        })
      if (op === 'order') {
        const o = await s.order(id, owner)
        const terms = o.service
          ? await s.one(
              "SELECT r.id,r.body,r.signature FROM ec_records r WHERE kind='license' AND ref=$1 AND created_at<=$2 AND NOT EXISTS(SELECT FROM ec_records x WHERE x.kind='revoke' AND x.ref=r.id AND x.created_at<=$2)",
              [o.service, o.created_at],
            )
          : await s.one(
              'SELECT f.license,f.digest,f.action,f.proof,a.public_key FROM sg_orders o JOIN sg_offers f ON f.id=o.offer JOIN sg_agents a ON f.agent=a.id WHERE o.id=$1',
              [id],
            )
        return json({
          ...o,
          terms,
          usage: await q(
            'SELECT * FROM ec_usage WHERE order_id=$1 ORDER BY seq',
            [id],
          ),
        })
      }
      if (op === 'pass') return json(await s.pass(id, owner))
      if (op === 'snapshot') {
        const row = await s.one(
          'SELECT * FROM ec_snapshots WHERE owner=$1 AND id=$2',
          [owner, id],
        )
        check(row, 'Unknown snapshot')
        return json(row)
      }
    } else {
      if (!origin(req))
        return res.status(403).json({ error: 'Use the official site' })
      if (op === 'publish') {
        check(JSON.stringify(b.body).length < 4096, 'Record too large')
        return json(await s.record(owner, b.body, b.signature))
      }
      if (op === 'save') return json(await s.save(owner, b))
      if (op === 'paymentPlan') return json(await paymentPlan(s, owner, b))
      if (op === 'submit')
        return json(await submit(s, await mainnet(), owner, b))
      if (op === 'reconcile') {
        check(isId(id), 'Use transfer UUID')
        return json(await reconcile(s, await mainnet(), owner, id))
      }
    }
    return res.status(404).json({ error: 'Unknown operation' })
  } catch (e) {
    if (e.code === '23505')
      return res
        .status(409)
        .json({
          error:
            'Duplicate or concurrent request. Check your history before retrying.',
        })
    const publicError =
      e instanceof RangeError &&
      e.message.length < 180 &&
      !/https?:|postgres|buffer/i.test(e.message)
    if (!publicError)
      console.warn(
        'Economy request rejected',
        String(op).slice(0, 30),
        e.code || e.name,
      )
    return res
      .status(422)
      .json({
        error: publicError
          ? e.message
          : 'Operation rejected. Check the input, network availability and your account permissions.',
      })
  }
}

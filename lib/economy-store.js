import {
  check,
  verifyEvent,
  validateRecord,
  eventMessage,
  valid,
  receiptWindow,
  checkUse,
  person,
} from './economy.js'
import {
  sha,
  canonical,
  registrationMessage,
  actionMessage,
  isHash,
  isId,
  checkSnapshot,
} from './sovereign.js'
import { verifyProof, fingerprint } from './privacy-sdk.js'
export const schema = [
  'CREATE TABLE IF NOT EXISTS ec_records(id text PRIMARY KEY,kind text NOT NULL,issuer text NOT NULL,ref text NOT NULL,body jsonb NOT NULL,signature text NOT NULL,private boolean NOT NULL,created_at timestamptz DEFAULT now())',
  'CREATE INDEX IF NOT EXISTS ec_refs ON ec_records(ref,kind)',
  "CREATE UNIQUE INDEX IF NOT EXISTS ec_once ON ec_records(kind,ref) WHERE kind IN ('revoke','rotate','award','accept','license','vault')",
  "CREATE UNIQUE INDEX IF NOT EXISTS ec_bid ON ec_records(ref,issuer) WHERE kind='bid'",
  'CREATE TABLE IF NOT EXISTS ec_access(grant_id text PRIMARY KEY REFERENCES ec_records(id),calls integer NOT NULL DEFAULT 0,revoked boolean DEFAULT false,expires timestamptz NOT NULL)',
  'CREATE TABLE IF NOT EXISTS ec_usage(nonce text PRIMARY KEY,grant_id text REFERENCES ec_access(grant_id),order_id uuid NOT NULL,seq integer NOT NULL,request jsonb NOT NULL,signature text NOT NULL,created_at timestamptz DEFAULT now(),UNIQUE(order_id,seq))',
  'CREATE TABLE IF NOT EXISTS ec_transfers(id uuid PRIMARY KEY,kind text NOT NULL,reference text NOT NULL,wallet text NOT NULL,outputs jsonb NOT NULL,units bigint NOT NULL,prior bigint NOT NULL,sig text UNIQUE NOT NULL,msg_hash text NOT NULL,confirmed_at timestamptz,slot bigint,created_at timestamptz DEFAULT now(),UNIQUE(kind,reference,prior))',
  'CREATE TABLE IF NOT EXISTS ec_snapshots(id text PRIMARY KEY,owner text NOT NULL,series text NOT NULL,seq integer NOT NULL,envelope jsonb NOT NULL,manifest jsonb NOT NULL,signature text NOT NULL,created_at timestamptz DEFAULT now(),UNIQUE(owner,series,seq))',
]
export function storage(query) {
  const one = async (s, p = []) => (await query(s, p))[0]
  const find = (id) =>
    one(
      "SELECT r.*,EXISTS(SELECT FROM ec_records x WHERE x.ref=r.id AND x.kind='revoke') AS revoked FROM ec_records r WHERE id=$1",
      [id],
    )
  async function get(id, kind) {
    const e = await find(id)
    check(
      e && e.kind === kind && !e.revoked && (await verifyEvent(e)),
      'No active signed ' + kind + ' record',
    )
    return e
  }
  async function order(id, owner) {
    check(isId(id), 'Use a paid order UUID')
    const row = await one(
      "SELECT buyer,seller,price,id,signature,paid_at,service::text AS service,record->>'sha256' AS digest,created_at FROM rc_orders WHERE id=$1 AND paid_at IS NOT NULL UNION ALL SELECT o.buyer,o.seller,o.price,o.id,o.payment_sig,o.paid_at,NULL,f.digest,o.created_at FROM sg_orders o JOIN sg_offers f ON o.offer=f.id WHERE o.id=$1 AND o.paid_at IS NOT NULL",
      [id],
    )
    check(
      row && [row.buyer, row.seller].includes(owner),
      'Sign in as the buyer or seller on this paid order',
    )
    const refunds = await query(
      "SELECT sig,units,confirmed_at,slot,id FROM ec_transfers WHERE reference=$1 AND kind='refund' ORDER BY created_at",
      [id],
    )
    const refunded = refunds
      .filter((x) => x.confirmed_at)
      .reduce((n, x) => n + BigInt(x.units), 0n)
    return {
      ...row,
      refunds,
      refunded: String(refunded),
      available: String(
        BigInt(row.price) - refunds.reduce((n, x) => n + BigInt(x.units), 0n),
      ),
      pending: refunds.some((x) => !x.confirmed_at),
    }
  }
  async function pass(id, owner) {
    const r = await order(id, owner)
    check(
      !r.pending && r.service && r.buyer === owner,
      'An archive purchase under this wallet is required',
    )
    const expires = receiptWindow({ ...r, refunded: BigInt(r.refunded) > 0n })
    return {
      order: id,
      service: r.service,
      wallet: owner,
      digest: r.digest,
      signature: r.signature,
      expires,
      price: r.price,
    }
  }
  async function passport(id) {
    check(isHash(id), 'Enter agent fingerprint')
    const a = await one('SELECT * FROM sg_agents WHERE id=$1', [id])
    check(a, 'Unknown agent')
    const m = registrationMessage(a.owner, a.public_key, a.name, a.capabilities)
    check(
      (await fingerprint(a.public_key)) === a.id &&
        valid(a.owner, m, a.wallet_signature) &&
        verifyProof(m, a.pq_signature, a.public_key),
      'Agent identity proof failed',
    )
    const receipts = await query(
      'SELECT id,action,proof FROM sg_receipts WHERE agent=$1 ORDER BY created_at DESC LIMIT 10',
      [id],
    )
    for (const r of receipts)
      check(
        r.action.agent === id &&
          r.action.owner === a.owner &&
          (await sha(actionMessage(r.action))) === r.id &&
          verifyProof(actionMessage(r.action), r.proof, a.public_key),
        'Invalid receipt proof',
      )
    const records = await query(
      "SELECT r.*,EXISTS(SELECT FROM ec_records x WHERE x.ref=r.id AND x.kind='revoke') AS revoked FROM ec_records r WHERE ref=$1 AND kind IN ('rotate','attest') ORDER BY created_at DESC LIMIT 50",
      [id],
    )
    const credentials = await Promise.all(
      records.map(async (r) => ({
        ...r,
        valid:
          !r.revoked &&
          (!r.body.data.expires || r.body.data.expires > Date.now()) &&
          (await verifyEvent(r)),
      })),
    )
    return {
      format: 'iNGRAiVE/passport/1',
      agent: a,
      active: !a.revoked,
      receipts,
      credentials,
      checkedAt: Date.now(),
    }
  }
  async function jobState(id) {
    const job = await get(id, 'job'),
      award = await one(
        "SELECT * FROM ec_records WHERE kind='award' AND ref=$1",
        [id],
      )
    const bid = award ? await get(award.body.data.bid, 'bid') : null
    return { job, award, bid }
  }
  async function record(owner, body, signature) {
    validateRecord(body)
    const message = eventMessage(body),
      id = await sha(message),
      { kind, data: d } = body
    check(
      body.issuer === owner && valid(owner, message, signature),
      'Wallet signature required',
    )
    let ref = id,
      privateRecord = false
    if (kind === 'attest' || kind === 'rotate') {
      ref = d.agent
      const a = await one(
        'SELECT owner FROM sg_agents WHERE id=$1 AND NOT revoked',
        [ref],
      )
      check(a, 'Active identity required')
      if (kind === 'rotate')
        check(
          a.owner === owner &&
            (await one(
              'SELECT id FROM sg_agents WHERE owner=$1 AND id=$2 AND NOT revoked',
              [owner, d.replacement],
            )),
          'Both identities must be active and yours',
        )
    } else if (kind === 'revoke') {
      const target = await find(d.target)
      check(
        target &&
          target.issuer === owner &&
          ['attest', 'grant', 'license'].includes(target.kind),
        'Only issuers can withdraw their own credentials',
      )
      ref = d.target
      privateRecord = target.private
    } else if (kind === 'license') {
      ref = d.service
      check(
        await one(
          "SELECT id FROM rc_services WHERE id=$1 AND owner=$2 AND active AND evidence->>'sha256'=$3",
          [ref, owner, d.digest],
        ),
        'Digest must match your active listing',
      )
    } else if (kind === 'grant') {
      const p = await pass(d.order, owner)
      ref = d.order
      privateRecord = true
      check(
        d.expires <= p.expires && p.service === d.service && d.key !== owner,
        'Grant exceeds receipt validity, key or scope',
      )
    } else if (kind === 'vault') {
      ref = d.vault
    } else if (kind === 'proof') {
      ref = d.agreement
      const deal = await get(ref, 'vault')
      check(
        owner === deal.body.data.seller && deal.body.data.deadline > Date.now(),
        'Seller proof required before deadline',
      )
    } else if (['bid', 'award', 'accept', 'delivery'].includes(kind)) {
      ref = d.job
      const { job, award, bid } = await jobState(ref)
      if (kind === 'bid') {
        check(
          !award &&
            job.issuer !== owner &&
            BigInt(d.price) <= BigInt(job.body.data.budget) &&
            job.body.data.deadline > Date.now(),
          'Bidding closed, self-bid, or price exceeds budget',
        )
      }
      if (kind === 'award') {
        check(
          !award &&
            job.issuer === owner &&
            (await get(d.bid, 'bid')).ref === ref &&
            job.body.data.deadline > Date.now(),
          'Invalid award',
        )
      }
      if (kind === 'delivery')
        check(
          bid?.issuer === owner && job.body.data.deadline > Date.now(),
          'Only the chosen provider may submit before deadline',
        )
      if (kind === 'accept') {
        const item = await get(d.delivery, 'delivery')
        check(
          job.issuer === owner &&
            item.ref === ref &&
            bid?.issuer === item.issuer,
          'Job, provider or delivery mismatch',
        )
      }
    }
    const args = [
      id,
      kind,
      owner,
      ref,
      JSON.stringify(body),
      signature,
      privateRecord,
    ]
    const write =
      "INSERT INTO ec_records(id,kind,issuer,ref,body,signature,private) SELECT $1,$2,$3,$4,$5::jsonb,$6,$7 WHERE (SELECT count(*) FROM ec_records WHERE issuer=$3 AND created_at>now()-interval '24 hours')<200 RETURNING id"
    let sql = write
    if (kind === 'grant') {
      sql =
        'WITH r AS (' +
        write +
        ') INSERT INTO ec_access(grant_id,expires) SELECT id,to_timestamp($8::double precision/1000) FROM r RETURNING grant_id AS id'
      args.push(d.expires)
    }
    if (kind === 'revoke' && privateRecord)
      sql =
        'WITH r AS (' +
        write +
        ') UPDATE ec_access SET revoked=true FROM r WHERE grant_id=$4 RETURNING r.id'
    if (kind === 'rotate')
      sql =
        'WITH r AS (' +
        write +
        '), revoked AS (UPDATE sg_agents SET revoked=true FROM r WHERE sg_agents.id=$4 AND owner=$3 RETURNING r.id), disabled AS (UPDATE sg_mandates SET revoked=true WHERE agent=$4 AND owner=$3 AND EXISTS(SELECT 1 FROM revoked)) SELECT id FROM revoked'
    const result = await one(sql, args)
    check(result, 'Daily limit or conflicting record')
    return { id, kind, reference: ref }
  }
  async function use(r, signature) {
    const g = await get(r.grant, 'grant')
    checkUse(g, r, signature)
    const d = g.body.data,
      p = await pass(d.order, g.issuer)
    const found = await one(
      'SELECT record FROM rc_orders WHERE id=$1 AND buyer=$2',
      [p.order, p.wallet],
    )
    check(
      found &&
        (await sha(Buffer.from(found.record.data, 'base64'))) === p.digest,
      'Archive integrity failure',
    )
    const item = await one(
      'WITH bumped AS (UPDATE ec_access SET calls=calls+1 WHERE grant_id=$1 AND calls<$2 AND expires>now() AND NOT revoked RETURNING calls) INSERT INTO ec_usage(nonce,grant_id,order_id,seq,request,signature) SELECT $3,$1,$4::uuid,(SELECT COALESCE(max(seq),0)+1 FROM ec_usage WHERE order_id=$4::uuid),$5::jsonb,$6 FROM bumped WHERE (SELECT count(*) FROM ec_usage WHERE order_id=$4::uuid)<100 RETURNING seq,created_at',
      [g.id, d.calls, r.nonce, p.order, JSON.stringify(r), signature],
    )
    check(item, 'Session or prepaid usage limit reached')
    return {
      receipt: {
        ...item,
        order: p.order,
        request: r,
        signature,
        grant: g.id,
        price: p.price,
        allocatedUnits: String((BigInt(p.price) * BigInt(item.seq)) / 100n),
        maxCalls: 100,
      },
      record: r.scope === 'access' ? found.record : undefined,
      verifiedDigest: p.digest,
    }
  }
  async function save(owner, { manifest: m, signature, envelope }) {
    check(
      m?.owner === owner &&
        isHash(m.series) &&
        Number.isInteger(m.seq) &&
        m.seq > 0 &&
        m.seq <= 1000 &&
        m.commitment === envelope?.commitment &&
        Number.isSafeInteger(m.at) &&
        Math.abs(m.at - Date.now()) < 300000 &&
        valid(m.key, checkpointMessage(m), signature) &&
        valid(owner, seriesMessage(owner, m.series, m.key), m.authorization),
      'Invalid checkpoint signatures',
    )
    await checkSnapshot(envelope)
    const id = await sha(checkpointMessage(m))
    const result = await one(
      "INSERT INTO ec_snapshots(id,owner,series,seq,envelope,manifest,signature) SELECT $1,$2,$3,$4,$5::jsonb,$6::jsonb,$7 WHERE (SELECT count(*) FROM ec_snapshots WHERE owner=$2)<100 AND COALESCE((SELECT id FROM ec_snapshots WHERE owner=$2 AND series=$3 AND seq=$4::int-1),'')=$8 AND ($4::int=1 OR $8<>'') RETURNING id,seq",
      [
        id,
        owner,
        m.series,
        m.seq,
        JSON.stringify(envelope),
        JSON.stringify(m),
        signature,
        m.previous,
      ],
    )
    check(result, 'Missing previous snapshot or 100-checkpoint storage limit')
    return result
  }
  return { one, order, record, passport, pass, jobState, use, save, find, get }
}
import { checkpointMessage, seriesMessage } from './economy.js'

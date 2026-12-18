import {
  Connection,
  Transaction,
  Keypair,
  VersionedTransaction,
} from '@solana/web3.js'
import {
  getMultisig,
  MULTISIG_SIZE,
  getAssociatedTokenAddressSync,
} from '@solana/spl-token'
import { ed25519 } from '@noble/curves/ed25519'
import { Buffer } from 'buffer'
import {
  canonical,
  USDC,
  sha,
  te,
  hex,
  nonce,
  encryptSnapshot,
  decryptSnapshot,
  isHash,
  isId,
} from './lib/sovereign.js'
import { MAINNET, SOL, base58 } from './lib/genesis.js'
import {
  pk,
  mint,
  memoProgram,
  memo,
  check,
  person,
  money,
  dollars,
  allocations,
  payments,
  sharedVault,
  sharedTransfer,
  valid,
  passChallenge,
  eventMessage,
  verifyEvent,
  validateRecord,
  requestMessage,
  seriesMessage,
  checkpointMessage,
} from './lib/economy.js'
globalThis.Buffer = Buffer
const $ = (id) => document.getElementById(id),
  v = (id) => $(id).value.trim(),
  set = (id, val) => ($(id).value = val),
  pretty = (x) => JSON.stringify(x, null, 2)
const c = new Connection(location.origin + '/api/rpc', {
  commitment: 'confirmed',
  wsEndpoint: 'wss://api.mainnet-beta.solana.com/',
  disableRetryOnRateLimit: true,
})
const api = '/api/economy',
  login = '/api/mnemosyne'
async function request(url, body) {
  const r = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(58000),
    ...(body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {}),
  })
  const data = await r.json()
  if (!r.ok) throw Error(data.error || 'Request failed')
  return data
}
const get = (op, params = {}) =>
    request(api + '?' + new URLSearchParams({ op, ...params })),
  post = (op, data) => request(api, { op, ...data })
let wallet,
  owner,
  busy = false,
  current,
  session,
  series,
  timer,
  quote,
  swap
function status(s, err = false) {
  $('status').className = err ? 'error' : ''
  $('status').textContent = s
}
function show(x) {
  $('out').textContent = pretty(x)
  $('result').hidden = false
  $('out').scrollTop = 0
}
function download(name, bytes) {
  const url = URL.createObjectURL(
      new Blob([bytes], { type: 'application/octet-stream' }),
    ),
    a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
function act(id, fn) {
  const button = $(id)
  button.onclick = async () => {
    if (busy) return
    busy = button.disabled = true
    try {
      status('Working…')
      const x = await fn()
      if (x !== undefined) show(x)
      status(x?.state || 'Complete')
    } catch (e) {
      status(e.message || 'Action cancelled', true)
    } finally {
      button.disabled = busy = false
      $('status').scrollIntoView({ block: 'nearest' })
    }
  }
}
function connected() {
  check(
    owner && wallet?.publicKey?.toString() === owner,
    'Connect Phantom first',
  )
  return owner
}
async function mainnet() {
  connected()
  check((await c.getGenesisHash()) === MAINNET, 'Solana mainnet required')
}
async function sign(s) {
  const signer = connected(),
    sig = hex((await wallet.signMessage(te.encode(s), 'utf8')).signature)
  check(valid(signer, s, sig), 'Invalid wallet signature')
  return sig
}
act('login', async () => {
  if (owner) {
    await request(login, { op: 'logout' })
    location.reload()
    return
  }
  wallet = window.phantom?.solana
  check(
    wallet?.isPhantom,
    'Open this site in Phantom or install its browser extension',
  )
  const walletId = (await wallet.connect()).publicKey.toString(),
    challenge = await request(login, { op: 'challenge', wallet: walletId })
  await request(login, {
    op: 'verify',
    wallet: walletId,
    nonce: challenge.nonce,
    signature: hex(
      (await wallet.signMessage(te.encode(challenge.message), 'utf8'))
        .signature,
    ),
  })
  owner = walletId
  $('login').textContent =
    owner.slice(0, 5) + '…' + owner.slice(-4) + ' / Sign out'
  wallet.on('accountChanged', () => location.reload())
  wallet.on('disconnect', () => location.reload())
  return { connected: owner }
})
act('history', () => {
  connected()
  return get('mine')
})
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('out').textContent)
    status('Copied')
  } catch {
    status('Select the output to copy it.', true)
  }
}
$('save').onclick = () =>
  download('ingraive-' + current + '.json', $('out').textContent)
async function health() {
  try {
    const h = await get('health')
    $('health').textContent = 'Finalized slot ' + h.slot.toLocaleString('en-GB')
    $('gate').textContent = h.tee
      ? 'Configuration detected. Verify a fresh quote before release.'
      : 'Attested compute unavailable. Secret release is blocked.'
  } catch {
    $('health').textContent = 'Connection unavailable'
  }
}
const pages = []
const f = (id, title, hint = '', type = 'text') =>
  '<label>' +
  title +
  (type === 'area' ? '<textarea rows="3"' : '<input type="' + type + '"') +
  ' autocomplete="off" spellcheck="false" id="' +
  id +
  '" placeholder="' +
  hint +
  '">' +
  (type === 'area' ? '</textarea>' : '') +
  '</label>'
const area = (id, title, hint) => f(id, title, hint, 'area'),
  amt = (id, label = 'Amount in USDC') => f(id, label, '0.00'),
  order = (id) => f(id, 'Paid order ID', 'Order UUID from My activity')
const btn = (id, text) => '<button id="' + id + '">' + text + '</button>',
  link = (url, t) => '<a class="cta" href="' + url + '">' + t + ' ↗</a>',
  row = (...items) => '<div class="actions">' + items.join('') + '</div>',
  more = (t, content) =>
    '<details><summary>' + t + '</summary>' + content + '</details>'
const num = (i) => String(i + 1).padStart(2, '0')
function page(title, description, contents) {
  const i = pages.length,
    id = title.toLowerCase().replaceAll(' ', '-'),
    section = document.createElement('section')
  section.id = id
  section.hidden = true
  section.innerHTML =
    '<h2>' + title + '<span>_</span></h2><p>' + description + '</p>' + contents
  $('tools').append(section)
  const a = document.createElement('a')
  a.href = '#' + id
  a.innerHTML = '<span>' + num(i) + '</span>' + title
  $('index').append(a)
  $('pick').add(new Option(num(i) + ' / ' + title, id))
  pages.push({ id, section, a, title })
}
function navigate() {
  const i = Math.max(
    0,
    pages.findIndex((p) => p.id === location.hash.slice(1)),
  )
  current = pages[i].id
  pages.forEach(({ section, a }, j) => {
    section.hidden = j !== i
    a.setAttribute('aria-current', String(i === j))
  })
  set('pick', current)
  $('position').textContent = 'OPERATION ' + num(i) + ' / 24'
  $('back').href = '#' + pages[(i + 23) % 24].id
  $('next').href = '#' + pages[(i + 1) % 24].id
  $('result').hidden = true
  status('')
  document.title = 'iNGRAiVE_ | ' + pages[i].title
  if (innerWidth > 820) {
    const active = pages[i].a,
      box = $('index').parentElement
    const diff =
      active.getBoundingClientRect().top - box.getBoundingClientRect().top
    if (diff < 0 || diff + active.offsetHeight > box.clientHeight)
      box.scrollTop += diff - 80
  }
  if (location.hash)
    window.scrollTo({
      top: Math.max(0, document.querySelector('.workspace').offsetTop - 14),
    })
}
const common =
  'USDC transfers require Phantom approval. The payer covers network fees and any new token accounts.'
page(
  'Payment Intents',
  'Request a ten-minute x402 quote for a verified archive. Check the seller, price, digest and any signed licence before approving the exact USDC payment.',
  f('service', 'Archive listing ID', 'Service UUID') +
    amt('ceiling', 'Maximum price in USDC') +
    row(
      btn('createIntent', 'Request quote'),
      link('/recall.html#directory', 'Browse listings'),
    ) +
    row(
      btn('settle', 'Review in checkout'),
      link('#multi-asset-checkout', 'Fund with another asset'),
    ),
)
page(
  'Agent Allowances',
  'Manage a one-time USDC limit for one member and one destination on Squads v4 vault 0. The external configuration authority can create or remove a cap. The cap remains until exhaustion or removal.',
  f('ms', 'Squads multisig address') +
    f('rule', 'Spending limit address', 'Leave empty when creating') +
    f('member', 'Member wallet') +
    f('dest', 'Approved destination') +
    amt('cap', 'Limit or payment in USDC') +
    row(
      btn('readRule', 'Inspect'),
      btn('createRule', 'Create limit'),
      btn('spendRule', 'Spend'),
      btn('removeRule', 'Remove'),
    ) +
    row(
      link('/sovereign.html#mandate', 'Agent mandates'),
      link('/sovereign.html#chain', 'Custom program status'),
    ),
)
page(
  'Service Escrow',
  'Create a public agreement and fund a two-of-three USDC account. The buyer, seller and mediator can release or return funds with two signatures. Solana enforces the quorum. Signers enforce delivery, deadlines and disputes. Any pair can bypass the agreement.',
  f('seller', 'Seller wallet') +
    f('mediator', 'Independent mediator wallet') +
    amt('stake') +
    f('terms', 'Public delivery terms') +
    f(
      'due',
      'Delivery deadline, local time (within 30 days)',
      '',
      'datetime-local',
    ) +
    row(btn('deal', 'Sign terms and review funding')) +
    more(
      'Submit delivery evidence or review the agreement',
      f('agreement', 'Agreement ID') +
        f('evidence', 'SHA-256 of delivered bytes') +
        row(
          btn('proof', 'Sign delivery proof'),
          btn('termsLookup', 'Review evidence'),
          link('#quorum-approvals', 'Release or refund'),
        ),
    ),
)
const keyFields = (p) =>
  order(p + 'Order') +
  f(p + 'Count', 'Maximum requests', '1–100') +
  f(p + 'Minutes', 'Valid for minutes', '1–1440') +
  row(
    btn(p + 'Sign', 'Authorize this tab'),
    btn(p + 'Use', 'Use once'),
    btn(p + 'Stop', 'Revoke key'),
  )
page(
  'Metered Sessions',
  'Prepay through an archive purchase. Each signed request checks the stored bytes against their digest and records cumulative usage. Up to 100 checks or reads share the original price over 24 hours. No new transfer per call.',
  keyFields('meter'),
)
const recon = (prefix) =>
  more(
    'Check settlement and retrieve receipts',
    f(prefix + 'Tx', 'Transfer ID', 'UUID from My activity') +
      row(btn(prefix + 'Check', 'Check finality')),
  )
const distribute = (p) =>
  area(
    p + 'Rows',
    'Recipients, one per line',
    p === 'split'
      ? 'Wallet 6000&#10;Wallet 4000'
      : 'Wallet 1.25&#10;Wallet 2.00',
  ) +
  row(btn(p + 'Pay', 'Review transfers')) +
  recon(p)
page(
  'Batch Payments',
  'Send to up to six wallets in one atomic transaction. Enter a wallet and decimal USDC amount per line. ' +
    common,
  distribute('batch'),
)
page(
  'Refund Receipts',
  'Return part or all of a paid order to the original buyer. The seller signs the refund. A finalized refund ends access passes. An uncertain payment stays locked until reconciled.',
  order('refundOrder') +
    amt('refundValue') +
    row(
      btn('refundLookup', 'Check balance'),
      btn('refundPay', 'Review refund'),
    ) +
    recon('refund'),
)
page(
  'Access Passes',
  'A finalized purchase grants the buyer 24 hours of access to that archive. Authenticate with Phantom, verify the receipt and retrieve the original bytes. Renew with a new purchase.',
  order('passOrder') +
    row(
      btn('passRead', 'Verify access'),
      btn('passUse', 'Authorize and retrieve'),
      link('#payment-intents', 'New purchase'),
    ) +
    more(
      'Prove access to another application',
      f('audience', 'Requesting application origin', 'https://example.com') +
        f(
          'challenge',
          'Application challenge',
          '64 lowercase hexadecimal characters',
        ) +
        row(btn('prove', 'Sign and verify challenge')),
    ),
)
page(
  'Multi-Asset Checkout',
  'Create a payment intent first. Swap an exact amount through Jupiter with a minimum USDC output covering your order. Swapping and paying are separate approvals. A swap cannot be reversed if the quote expires.',
  f('asset', 'Input mint') +
    f(
      'inputAmount',
      'Input amount in raw units',
      '1 SOL = 1000000000 lamports',
    ) +
    f('slip', 'Slippage in basis points') +
    row(
      btn('route', 'Get route'),
      btn('execute', 'Review swap'),
      btn('checkout', 'Review payment'),
      link('#payment-intents', 'Payment intent'),
    ),
)
set('asset', SOL)
set('slip', '50')
page(
  'Transaction Preflight',
  'Simulate a serialized transaction against Solana mainnet without submitting it. Compare writable accounts, fees and program logs. Simulation skips signature checks and balances can change between slots.',
  area('raw', 'Base64 transaction', 'Unsigned legacy or v0 transaction') +
    row(btn('preflight', 'Simulate')),
)
page(
  'Quorum Approvals',
  'Create an SPL multisig with 2 to 5 signers. The threshold and membership are fixed. Keep the address and signer list. Account rent may be unrecoverable. Co-signers must exchange the proposal before the recent blockhash expires.',
  more(
    'Create and fund a shared account',
    area('members', 'All signer wallets, including yours') +
      f('threshold', 'Required signatures') +
      amt('funds') +
      row(btn('fund', 'Review funding')),
  ) +
    f('vault', 'Multisig address') +
    row(btn('vaultCheck', 'Inspect account')) +
    area('group', 'Exactly the required signers, fee payer first') +
    f('sendTo', 'Recipient wallet') +
    amt('release') +
    f('ref', 'Agreement ID for escrow', 'Leave empty for a standard multisig') +
    row(btn('propose', 'Prepare proposal')) +
    area('packet', 'Proposal shared privately between signers') +
    row(
      btn('cosign', 'Review and sign'),
      btn('share', 'Copy proposal'),
      btn('broadcast', 'Submit signed transfer'),
    ),
)
page(
  'Scoped Session Keys',
  'Grant this tab temporary read access to one purchased archive. The private key stays in memory and cannot spend. Closing the tab loses the key. Use the revocation feed to disable an earlier grant.',
  keyFields('access') + row(link('#revocation-feed', 'Revoke by ID')),
)
page(
  'Treasury Splits',
  'Divide a payment between up to six wallets. Enter weights in basis points totalling 10,000. The last wallet receives any rounding remainder. ' +
    common,
  amt('total', 'Total USDC') + distribute('split'),
)
page(
  'Agent Passport',
  'Verify registration signatures and recent signed activity. Export the public keys, credentials and evidence for another application. Evaluate each issuer independently.',
  f('fingerprint', 'Agent fingerprint') +
    row(
      btn('passport', 'Verify passport'),
      link('/sovereign.html#identity', 'Agent registry'),
    ),
)
page(
  'Trust Attestations',
  'Sign a public, expiring claim about a registered agent. A signature identifies the issuer. Check the evidence behind each claim.',
  f('subject', 'Agent fingerprint') +
    f('claim', 'Public statement') +
    f('expires', 'Expires within a year', '', 'datetime-local') +
    row(btn('attest', 'Sign claim'), btn('credentials', 'Review agent')),
)
page(
  'Revocation Feed',
  'Revoke your own credential or link an old agent to a new identity you control. Rotation disables the old agent and its mandates. Session revocations remain private.',
  f('target', 'Claim, licence or grant ID') +
    f('reason', 'Reason') +
    row(btn('withdraw', 'Revoke'), btn('revocations', 'Public feed')) +
    more(
      'Rotate a registered identity',
      f('old', 'Old fingerprint') +
        f('replacement', 'Replacement fingerprint') +
        row(btn('rotate', 'Rotate permanently')),
    ),
)
page(
  'Content Licensing',
  'Sign usage terms for an active archive you own. The listing and digest must match. Publish a new listing for different terms. Previous orders retain their original record.',
  f('listing', 'Archive listing ID') +
    f('digest', 'SHA-256 of listed content') +
    f('licence', 'Public terms') +
    row(
      btn('license', 'Sign licence'),
      btn('lookup', 'Read listing terms'),
      link('/recall.html#publish', 'Publish archive'),
    ) +
    order('licensedOrder') +
    row(btn('lookupOrder', 'View order terms')),
)
page(
  'Encrypted Delivery',
  'Use the agent exchange to encrypt content for the buyer, pay with x402 and verify the decrypted digest. Both parties need registered agent keys. Public archive listings do not protect confidential files.',
  row(
    link('/sovereign.html#exchange', 'Open encrypted exchange'),
    link('/sovereign.html#identity', 'Register keys'),
  ) +
    order('encryptedOrder') +
    row(btn('deliveryCheck', 'Inspect paid order')),
)
page(
  'Mirror Mesh',
  'Compare a public IPFS file across two gateways against its SHA-256. Publish a Solana memo for a matching file or verify an existing anchor. Supply a pinned CID. Public gateways see your request.',
  f('cid', 'IPFS CID') +
    f('hash', 'Expected SHA-256') +
    f('mirrorFile', 'Optional local file to compute digest', '', 'file') +
    row(
      btn('hashFile', 'Hash file'),
      btn('probe', 'Test gateways'),
      btn('anchor', 'Review anchor'),
    ) +
    f('mirrorSig', 'Finalized memo transaction') +
    f('mirrorOwner', 'Expected publisher wallet') +
    row(btn('retrieve', 'Verify and download')),
)
page(
  'Storage Planner',
  'Compare the IG3 transaction count with a one-transaction IPFS anchor using current base fees. IG3 supports up to 64 KiB of uncompressed bytes. Priority fees, pinning and platform fees are separate.',
  f('planFile', 'Local file, up to 64 MiB', '', 'file') +
    f('size', 'Or enter byte count') +
    row(
      btn('plan', 'Calculate costs'),
      link('/studio.html', 'Engrave'),
      link('#mirror-mesh', 'Anchor a mirror'),
    ),
)
page(
  'Checkpoint Scheduler',
  'Encrypt this JSON locally with a passphrase and sign a chain of snapshots. Keep the tab open and your passphrase safe. Browser sleep can delay saves. Up to 100 hosted snapshots per wallet.',
  area('state', 'Current JSON state') +
    f('password', 'Passphrase, at least 14 characters', '', 'password') +
    f('interval', 'Minutes between saves', '1–1440') +
    row(
      btn('start', 'Sign and start'),
      btn('stop', 'Stop'),
      btn('list', 'My snapshots'),
    ) +
    '<p id="clock"></p>' +
    f('checkpoint', 'Checkpoint ID') +
    row(btn('restore', 'Verify and restore')),
)
page(
  'Compute Job Exchange',
  'Publish a public task, select a signed bid and approve a delivered file by digest. The requester pays the selected provider after acceptance. Funds are not reserved. Keep secrets off the public board.',
  row(btn('jobs', 'Browse jobs')) +
    more(
      'Post a job',
      f('task', 'Task') +
        f('criteria', 'Acceptance criteria') +
        amt('budget', 'Maximum USDC') +
        f(
          'deadline',
          'Delivery deadline within 30 days',
          '',
          'datetime-local',
        ) +
        row(btn('job', 'Sign job')),
    ) +
    f('jobId', 'Job ID') +
    row(btn('showJob', 'View bids and delivery')) +
    more(
      'Bid or assign a provider',
      amt('bidPrice', 'Bid USDC') +
        f('offer', 'Proposal') +
        row(btn('bid', 'Sign bid')) +
        f('bidId', 'Selected bid ID') +
        row(btn('award', 'Award job')),
    ) +
    more(
      'Deliver or accept work',
      f('artifact', 'HTTPS location') +
        f('outputHash', 'Result SHA-256') +
        row(btn('deliver', 'Sign delivery')) +
        f('deliveryId', 'Delivery ID') +
        f('received', 'Delivered file to check before signing', '', 'file') +
        row(btn('accept', 'Verify and accept'), btn('payout', 'Review payout')),
    ) +
    recon('job'),
)
page(
  'Attestation Gate',
  'Check worker configuration before sending confidential input. The compute client requires a fresh nonce, pinned verifier signature, approved measurement and a bound encryption key.',
  '<p id="gate">Checking configuration…</p>' +
    row(
      btn('gateStatus', 'Check infrastructure'),
      link('/sovereign.html#compute', 'Open compute'),
    ),
)
page(
  'RPC Quorum',
  'Ask multiple providers for a common finalized slot and compare block hashes. A majority must agree. A partial result means independent confirmation is missing.',
  row(btn('quorum', 'Compare providers')),
)
page(
  'Public Audit Trail',
  'Trace public records by ID and verify author signatures. Search for a wallet or operation. Paid order history and private session grants are restricted to their participants.',
  f('search', 'Wallet or public record ID') +
    row(
      btn('feed', 'Search public records'),
      btn('trace', 'Trace by ID'),
      link('/sovereign.html#receipts', 'Agent receipts'),
    ),
)
const date = (id) => new Date(v(id)).getTime()
const approve = (msg) => check(confirm(msg), 'Cancelled')
const bytes = (tx) =>
  Buffer.from(
    tx.serialize({ requireAllSignatures: false, verifySignatures: false }),
  ).toString('base64')
async function txFor(instructions) {
  await mainnet()
  const bh = await c.getLatestBlockhash('confirmed')
  return new Transaction({
    feePayer: pk(owner),
    recentBlockhash: bh.blockhash,
  }).add(...instructions)
}
async function review(tx, details) {
  const raw = bytes(tx),
    simulation = await post('simulate', { raw })
  check(
    simulation.messageHash === (await sha(tx.serializeMessage())),
    'Preflight returned a different message',
  )
  show({ details, simulation })
  check(
    simulation.ok && simulation.feeLamports !== null,
    'Simulation failed. ' + JSON.stringify(simulation.error),
  )
  approve(
    'Solana mainnet\n' +
      pretty(details) +
      '\nBase and priority fee in lamports: ' +
      simulation.feeLamports +
      '\nCheck account costs and all instructions in Phantom.',
  )
  return simulation
}
async function signed(tx) {
  connected()
  const expected = Buffer.from(tx.serializeMessage()),
    result = await wallet.signTransaction(tx)
  check(
    expected.equals(result.serializeMessage()) &&
      result.verifySignatures(false) &&
      result.signatures.some(
        (x) => x.publicKey.toString() === owner && x.signature,
      ),
    'Transaction changed or signature missing',
  )
  return result
}
async function send(tx) {
  await mainnet()
  check(tx.verifySignatures(), 'Missing or invalid signature')
  const sig = base58(tx.signature)
  show({ sig, state: 'Submitting. Check this signature before retrying.' })
  try {
    const actual = await c.sendRawTransaction(tx.serialize(), {
      skipPreflight: false,
      preflightCommitment: 'confirmed',
      maxRetries: 2,
    })
    check(sig === actual, 'RPC returned a different signature')
    return {
      sig,
      state: 'Submitted. Check finality on Solana.',
      explorer: 'https://explorer.solana.com/tx/' + sig,
    }
  } catch {
    return {
      sig,
      state: 'Submission uncertain. Check the signature before retrying.',
    }
  }
}
async function direct(instructions, details, key) {
  const tx = await txFor(instructions)
  await review(tx, details)
  if (key) tx.partialSign(key)
  const r = await send(await signed(tx))
  return { ...details, ...r }
}
async function record(kind, data) {
  const body = validateRecord({
    kind,
    data,
    issuer: connected(),
    at: Date.now(),
    nonce: nonce(),
  })
  return post('publish', { body, signature: await sign(eventMessage(body)) })
}
const readOrder = (id) => {
  connected()
  return get('order', { id: v(id) })
}
const feed = async (q = '', kind = '') => {
  const result = await get('feed', { q, kind })
  for (const x of result.records)
    check(await verifyEvent(x), 'Record signature failed')
  return result
}
async function trace(id) {
  const x = await get('trace', { id })
  for (const r of x.records)
    check(await verifyEvent(r), 'Record signature failed')
  return x
}
function intent() {
  check(
    quote && quote.buyer === connected() && quote.expiresAt > Date.now(),
    'Request a fresh payment intent first',
  )
  return quote
}
act('createIntent', async () => {
  quote = swap = null
  const buyer = connected(),
    service = v('service'),
    max = dollars(v('ceiling'))
  const [r, terms] = await Promise.all([
    request('/api/recall', { op: 'quote', buyer, service, max }),
    feed(service, 'license'),
  ])
  check(
    isId(r.id) &&
      r.asset === USDC &&
      BigInt(r.price) <= BigInt(max) &&
      r.expiresAt > Date.now(),
    'Invalid payment intent',
  )
  quote = { ...r, service, buyer, max }
  return {
    priceUSDC: money(r.price),
    expires: new Date(r.expiresAt).toLocaleString(),
    intent: quote,
    terms: terms.records.filter((x) => !x.revoked),
  }
})
for (const id of ['settle', 'checkout'])
  act(id, () => {
    sessionStorage.setItem('ec-intent', JSON.stringify(intent()))
    location.assign('/recall.html?intent=' + quote.id + '#payment')
  })
act('route', async () => {
  const o = intent()
  swap = null
  const r = await request('/api/terminal?op=order', {
    inputMint: v('asset'),
    outputMint: USDC,
    amount: v('inputAmount'),
    slippageBps: Number(v('slip')),
    taker: owner,
  })
  check(
    r.execution &&
      r.inputMint === v('asset') &&
      r.outputMint === USDC &&
      r.inAmount === v('inputAmount') &&
      BigInt(r.minimumOut) >= BigInt(o.price),
    'No executable route covering the USDC price. Check the input amount.',
  )
  swap = { ...r, id: o.id }
  const { transaction, authorization, ...details } = swap
  return { ...details, minimum: money(r.minimumOut), due: money(o.price) }
})
act('execute', async () => {
  const o = intent(),
    r = swap
  await mainnet()
  check(
    r?.id === o.id &&
      r.expiresAt > Date.now() &&
      r.inputMint === v('asset') &&
      r.inAmount === v('inputAmount'),
    'Refresh the route',
  )
  swap = null
  const tx = VersionedTransaction.deserialize(
      Buffer.from(r.transaction, 'base64'),
    ),
    expected = Buffer.from(tx.message.serialize())
  check(
    tx.message.staticAccountKeys[0].toString() === owner,
    'Unexpected swap payer',
  )
  approve(
    'Swap ' +
      r.inAmount +
      ' base units of ' +
      r.inputMint +
      ' for at least ' +
      money(r.minimumOut) +
      ' via Jupiter? This swap is separate from payment.',
  )
  const result = await wallet.signTransaction(tx)
  check(
    expected.equals(Buffer.from(result.message.serialize())) &&
      r.expiresAt > Date.now(),
    'Swap changed or expired',
  )
  return request('/api/terminal?op=execute', {
    signedTransaction: bytes(result),
    authorization: r.authorization,
  })
})
for (const op of ['read', 'spend', 'create', 'remove'])
  act(op + 'Rule', async () => {
    await mainnet()
    const { allowance } = await import('./lib/economy-limit.js')
    const { instructions, ...details } = await allowance(c, owner, op, {
      multisig: v('ms'),
      limit: v('rule'),
      member: v('member'),
      recipient: v('dest'),
      amount: v('cap'),
    })
    if (!instructions) return details
    const result = await direct(instructions, { action: op, ...details })
    set('rule', details.limit)
    return result
  })
act('preflight', () => post('simulate', { raw: v('raw') }))
async function pay(b, field) {
  connected()
  const p = await post('paymentPlan', b)
  check(
    p.wallet === owner &&
      p.reference === b.reference &&
      p.kind === b.kind &&
      (!b.outputs || canonical(b.outputs) === canonical(p.outputs)) &&
      (!b.units || b.units === p.units),
    'Unexpected payment plan',
  )
  const tx = await txFor(payments(owner, p.outputs, p.memo))
  await review(tx, {
    operation: p.kind,
    total: money(p.units),
    reference: p.reference,
    recipients: p.outputs.map((x) => [x.wallet, money(x.units)]),
  })
  const s = await signed(tx)
  show({
    reference: p.reference,
    sig: base58(s.signature),
    state: 'If interrupted check My activity before retrying',
  })
  const r = await post('submit', { ...b, raw: bytes(s) })
  set(field + 'Tx', r.id)
  $(field + 'Tx').closest('details').open = true
  return r
}
for (const k of ['batch', 'split'])
  act(k + 'Pay', () =>
    pay(
      {
        kind: k,
        reference: crypto.randomUUID(),
        outputs: allocations(v('total'), v(k + 'Rows'), k === 'split'),
      },
      k,
    ),
  )
for (const k of ['batch', 'split', 'refund', 'job'])
  act(k + 'Check', () => post('reconcile', { id: v(k + 'Tx') }))
act('refundLookup', () => readOrder('refundOrder'))
act('refundPay', () =>
  pay(
    {
      kind: 'refund',
      reference: v('refundOrder'),
      units: dollars(v('refundValue')),
    },
    'refund',
  ),
)
act('payout', () => pay({ kind: 'payout', reference: v('jobId') }, 'job'))
const keySign = (k, msg) =>
  hex(ed25519.sign(te.encode(msg), k.secretKey.slice(0, 32)))
async function grant(p, scope = p) {
  const pass = await get('pass', { id: v(p + 'Order') }),
    k = Keypair.generate(),
    quick = p === 'pass',
    minutes = quick ? 2 : Number(v(p + 'Minutes'))
  check(
    pass.wallet === connected() &&
      Number.isInteger(minutes) &&
      minutes > 0 &&
      minutes <= 1440,
    'Choose 1–1440 minutes for this wallet',
  )
  const data = {
    order: pass.order,
    service: pass.service,
    key: String(k.publicKey),
    expires: Math.min(pass.expires, Date.now() + minutes * 60000),
    scope,
    calls: quick ? 1 : Number(v(p + 'Count')),
  }
  const result = await record('grant', data)
  session = { k, ...data, id: result.id, digest: pass.digest }
  return { ...result, ...data }
}
async function use(p, scope = p) {
  const g = session
  check(
    g && g.scope === scope && g.order === v(p + 'Order'),
    'Authorize this tab for the selected order first',
  )
  const request = { grant: g.id, nonce: nonce(), at: Date.now(), scope }
  const r = await post('use', {
    request,
    signature: keySign(g.k, requestMessage(request)),
  })
  check(r.verifiedDigest === g.digest, 'Digest mismatch')
  if (r.record) {
    const data = Buffer.from(r.record.data, 'base64')
    check((await sha(data)) === g.digest, 'Content verification failed')
    download('ingraive-' + g.digest.slice(0, 12) + '.bin', data)
  }
  return { receipt: r.receipt, digest: g.digest }
}
for (const p of ['meter', 'access']) {
  set(p + 'Count', '10')
  set(p + 'Minutes', '30')
  act(p + 'Sign', () => grant(p))
  act(p + 'Use', () => use(p))
  act(p + 'Stop', async () => {
    check(session?.scope === p, 'Use the revocation feed for an earlier key')
    const r = await record('revoke', {
      target: session.id,
      reason: 'Session ended',
    })
    session = null
    return r
  })
}
act('prove', async () => {
  const proof = {
    wallet: connected(),
    order: v('passOrder'),
    audience: v('audience'),
    nonce: v('challenge'),
    at: Date.now(),
  }
  const signature = await sign(passChallenge(proof))
  return {
    proof,
    signature,
    verification: await post('verifyPass', { proof, signature }),
  }
})
act('passRead', () => {
  connected()
  return get('pass', { id: v('passOrder') })
})
act('passUse', async () => {
  await grant('pass', 'access')
  return use('pass', 'access')
})
const wallets = (id) =>
  v(id)
    .split(/[\s,]+/)
    .map(person)
async function fund(escrow) {
  await mainnet()
  const members = escrow
      ? [owner, person(v('seller')), person(v('mediator'))]
      : wallets('members'),
    threshold = escrow ? 2 : +v('threshold'),
    units = dollars(v(escrow ? 'stake' : 'funds'))
  const fields = escrow
    ? {
        seller: members[1],
        mediator: members[2],
        terms: v('terms'),
        deadline: date('due'),
        units,
      }
    : { members, threshold, units }
  const hash = await sha(canonical(fields)),
    a = sharedVault(
      owner,
      members,
      threshold,
      await c.getMinimumBalanceForRentExemption(MULTISIG_SIZE),
      units,
      hash,
    )
  const agreement = escrow
    ? await record('vault', { ...fields, vault: a.vault })
    : null
  if (escrow) {
    set('agreement', agreement.id)
    set('ref', agreement.id)
  }
  set('vault', a.vault)
  const details = {
    vault: a.vault,
    agreement: agreement?.id,
    members,
    threshold,
    deposit: money(units),
    warning: 'Membership is fixed. Rent may be unrecoverable.',
  }
  show(details)
  return direct(a.instructions, details, a.key)
}
act('deal', () => fund(true))
act('fund', () => fund(false))
act('proof', () =>
  record('proof', { agreement: v('agreement'), digest: v('evidence') }),
)
act('termsLookup', () => trace(v('agreement')))
async function readVault(vault) {
  const key = pk(person(vault)),
    a = await getMultisig(c, key, 'finalized')
  check(
    a.isInitialized && a.m >= 2 && a.n <= 5 && a.m <= a.n,
    'Unsupported multisig',
  )
  const balance = await c.getTokenAccountBalance(
    getAssociatedTokenAddressSync(mint, key),
    'finalized',
  )
  return {
    vault,
    threshold: a.m,
    signers: Array.from({ length: a.n }, (_, i) =>
      String(a['signer' + (i + 1)]),
    ),
    balance: money(balance.value.amount),
  }
}
act('vaultCheck', () => readVault(v('vault')))
async function packetTx(p) {
  await mainnet()
  const a = await readVault(p.vault)
  check(
    p.members.length === a.threshold &&
      p.members.every((k) => a.signers.includes(k)) &&
      p.members.includes(owner),
    'Check quorum, signer list and connected wallet',
  )
  if (p.escrow) {
    const t = await trace(p.reference),
      deal = t.records.find(
        (x) => x.id === p.reference && x.body.kind === 'vault',
      )
    check(deal, 'Unknown agreement')
    const d = deal.body.data,
      buyer = deal.body.issuer
    check(
      a.threshold === 2 &&
        canonical(a.signers) === canonical([buyer, d.seller, d.mediator]) &&
        p.vault === d.vault &&
        p.units === d.units,
      'Vault differs from agreement',
    )
    check(
      (p.recipient === d.seller &&
        t.records.some(
          (x) =>
            x.body.kind === 'proof' &&
            x.body.issuer === d.seller &&
            x.body.data.agreement === deal.id,
        )) ||
        (p.recipient === buyer && Date.now() >= d.deadline),
      'Seller needs delivery proof. Buyer refunds open at the deadline.',
    )
  }
  const tx = sharedTransfer(p)
  for (const [k, sig] of Object.entries(p.signatures)) {
    check(
      p.members.includes(k) && /^[a-f0-9]{128}$/.test(sig),
      'Invalid signer',
    )
    tx.addSignature(pk(k), Buffer.from(sig, 'hex'))
  }
  check(tx.verifySignatures(false), 'Invalid proposal signatures')
  return tx
}
act('propose', async () => {
  const p = {
    vault: v('vault'),
    members: wallets('group'),
    recipient: v('sendTo'),
    units: dollars(v('release')),
    reference: v('ref') || nonce(),
    escrow: !!v('ref'),
    blockhash: (await c.getLatestBlockhash()).blockhash,
    signatures: {},
  }
  await packetTx(p)
  set('packet', pretty(p))
  return p
})
act('cosign', async () => {
  const p = JSON.parse(v('packet')),
    tx = await packetTx(p)
  await review(tx, {
    source: p.vault,
    feePayer: p.members[0],
    destination: p.recipient,
    amount: money(p.units),
    agreement: p.escrow ? p.reference : 'Standard transfer. No escrow checks.',
  })
  const r = await signed(tx)
  p.signatures = Object.fromEntries(
    r.signatures
      .filter((x) => x.signature)
      .map((x) => [String(x.publicKey), hex(x.signature)]),
  )
  set('packet', pretty(p))
  return {
    signedBy: Object.keys(p.signatures),
    ready: r.verifySignatures(),
    reference: p.reference,
  }
})
act('share', async () => {
  await navigator.clipboard.writeText(v('packet'))
  return { state: 'Proposal copied' }
})
act('broadcast', async () => {
  const p = JSON.parse(v('packet')),
    tx = await packetTx(p)
  approve(
    'Submit ' +
      money(p.units) +
      ' from ' +
      p.vault +
      ' to ' +
      p.recipient +
      '?',
  )
  return send(tx)
})
act('passport', () => get('passport', { id: v('fingerprint') }))
act('attest', () =>
  record('attest', {
    agent: v('subject'),
    claim: v('claim'),
    expires: date('expires'),
  }),
)
act('credentials', () => get('passport', { id: v('subject') }))
act('withdraw', () => {
  approve('Revoke this credential permanently?')
  return record('revoke', { target: v('target'), reason: v('reason') })
})
act('revocations', async () => ({
  withdrawals: (await feed('', 'revoke')).records,
  rotations: (await feed('', 'rotate')).records,
}))
act('rotate', () => {
  approve('Permanently disable the old identity and its mandates?')
  return record('rotate', { agent: v('old'), replacement: v('replacement') })
})
act('license', () =>
  record('license', {
    service: v('listing'),
    digest: v('digest'),
    terms: v('licence'),
  }),
)
act('lookup', () => trace(v('listing')))
act('lookupOrder', () => readOrder('licensedOrder'))
act('deliveryCheck', () => readOrder('encryptedOrder'))
const file = (id) => {
  const f = $(id).files[0]
  check(
    f && f.size > 0 && f.size <= 67108864,
    'Choose a file from 1 byte to 64 MiB',
  )
  return f
}
const digestOf = async (id) => sha(await file(id).arrayBuffer())
act('hashFile', async () => {
  const digest = await digestOf('mirrorFile')
  set('hash', digest)
  return { digest }
})
function target() {
  const cid = v('cid'),
    digest = v('hash')
  check(
    /^(Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{48,108})$/.test(cid) &&
      isHash(digest),
    'Use a file CID and a lowercase SHA-256',
  )
  return { cid, digest, text: 'IG-MIRROR/1:' + digest + ':' + cid }
}
async function mirrors({ cid, digest }, save = false) {
  let match
  const gateways = await Promise.all(
    ['ipfs.io', 'dweb.link'].map(async (host) => {
      try {
        const r = await fetch('https://' + host + '/ipfs/' + cid, {
          signal: AbortSignal.timeout(18000),
          referrerPolicy: 'no-referrer',
          credentials: 'omit',
        })
        if (!r.ok) throw Error()
        const reader = r.body.getReader(),
          parts = []
        let size = 0
        for (;;) {
          const { value, done } = await reader.read()
          if (done) break
          size += value.length
          if (size > 67108864) {
            await reader.cancel()
            throw Error()
          }
          parts.push(value)
        }
        const data = await new Blob(parts).arrayBuffer(),
          actual = await sha(data)
        if (actual === digest) match = data
        return { host, size, actual, verified: actual === digest }
      } catch {
        return { host, verified: false, unavailable: true }
      }
    }),
  )
  if (save && match) download('mirror-' + digest.slice(0, 12) + '.bin', match)
  return { cid, digest, gateways, verified: !!match }
}
act('probe', () => mirrors(target()))
act('anchor', async () => {
  const t = target(),
    r = await mirrors(t)
  show(r)
  check(r.verified, 'No matching public mirror')
  return direct([memo(t.text)], { cid: t.cid, digest: t.digest, public: true })
})
act('retrieve', async () => {
  const t = target(),
    owner = person(v('mirrorOwner'))
  check((await c.getGenesisHash()) === MAINNET, 'Mainnet required')
  const tx = await c.getParsedTransaction(v('mirrorSig'), {
    commitment: 'finalized',
    maxSupportedTransactionVersion: 0,
  })
  check(
    tx?.meta &&
      !tx.meta.err &&
      tx.transaction.message.accountKeys[0].pubkey.toString() === owner &&
      tx.transaction.message.instructions.some(
        (x) => x.programId.equals(memoProgram) && x.parsed === t.text,
      ),
    'Finalized publisher anchor not found',
  )
  return mirrors(t, true)
})
act('plan', () =>
  get('plan', {
    size: $('planFile').files.length
      ? file('planFile').size
      : Number(v('size')),
  }),
)
function stop() {
  clearInterval(timer)
  timer = series = null
  $('clock').textContent = 'Scheduler stopped.'
}
async function capture() {
  const s = series
  check(s && connected() === s.owner && !s.saving, 'Scheduler unavailable')
  s.saving = true
  try {
    const envelope = await encryptSnapshot(JSON.parse(v('state')), s.pass)
    check(series === s, 'Scheduler stopped')
    const manifest = {
      owner: s.owner,
      series: s.series,
      key: s.key,
      authorization: s.authorization,
      previous: s.previous,
      seq: s.seq + 1,
      at: Date.now(),
      commitment: envelope.commitment,
    }
    const result = await post('save', {
      manifest,
      envelope,
      signature: keySign(s.k, checkpointMessage(manifest)),
    })
    check(
      result.id === (await sha(checkpointMessage(manifest))),
      'Invalid checkpoint ID',
    )
    s.previous = result.id
    s.seq = result.seq
    if (series === s) {
      set('checkpoint', result.id)
      $('clock').textContent =
        'Saved checkpoint ' +
        result.seq +
        ' at ' +
        new Date().toLocaleTimeString() +
        '. Interval ' +
        s.interval +
        ' min.'
    }
    return result
  } finally {
    s.saving = false
  }
}
set('interval', '15')
act('start', async () => {
  const interval = +v('interval'),
    pass = $('password').value
  check(
    !series &&
      Number.isInteger(interval) &&
      interval > 0 &&
      interval <= 1440 &&
      pass.length >= 14,
    'Stop any active schedule. Use 1–1440 minutes and a 14+ character passphrase.',
  )
  JSON.parse(v('state'))
  const k = Keypair.generate(),
    id = nonce(),
    key = String(k.publicKey),
    authorization = await sign(seriesMessage(connected(), id, key))
  series = {
    owner,
    k,
    series: id,
    key,
    authorization,
    previous: '',
    seq: 0,
    interval,
    pass,
  }
  try {
    const r = await capture()
    timer = setInterval(() => {
      if (series && !series.saving)
        capture().catch((e) => {
          stop()
          $('clock').textContent = 'Stopped. ' + e.message
        })
    }, interval * 60000)
    return r
  } catch (e) {
    stop()
    throw e
  }
})
act('stop', stop)
act('list', async () => {
  connected()
  return (await get('mine')).checkpoints
})
act('restore', async () => {
  check(!series, 'Stop the schedule before restoring')
  const id = v('checkpoint'),
    r = await get('snapshot', { id }),
    m = r.manifest
  check(
    m.owner === connected() &&
      m.commitment === r.envelope.commitment &&
      valid(owner, seriesMessage(owner, m.series, m.key), m.authorization) &&
      valid(m.key, checkpointMessage(m), r.signature) &&
      (await sha(checkpointMessage(m))) === id,
    'Snapshot signature mismatch',
  )
  const data = await decryptSnapshot(r.envelope, $('password').value)
  if (v('state'))
    approve('Replace the current JSON with the verified checkpoint?')
  set('state', pretty(data))
  return { restored: id, seq: m.seq, previous: m.previous }
})
const job = () => v('jobId')
act('jobs', () => feed('', 'job'))
act('job', async () => {
  const r = await record('job', {
    task: v('task'),
    criteria: v('criteria'),
    deadline: date('deadline'),
    budget: dollars(v('budget')),
  })
  set('jobId', r.id)
  return r
})
act('showJob', () => trace(job()))
act('bid', () =>
  record('bid', {
    job: job(),
    price: dollars(v('bidPrice')),
    offer: v('offer'),
  }),
)
act('award', () => record('award', { job: job(), bid: v('bidId') }))
act('deliver', () =>
  record('delivery', {
    job: job(),
    digest: v('outputHash'),
    location: v('artifact'),
  }),
)
act('accept', async () => {
  const id = job(),
    delivery = v('deliveryId'),
    entry = (await trace(id)).records.find(
      (x) => x.id === delivery && x.body.kind === 'delivery',
    )
  check(
    entry && entry.body.data.digest === (await digestOf('received')),
    'Delivery mismatch',
  )
  approve('Confirm that the work meets your criteria?')
  return record('accept', { job: id, delivery })
})
act('gateStatus', async () => {
  const r = await request('/api/sovereign?op=health')
  return { remote: r.remote, chainPolicy: r.chainPolicy, x402: r.x402 }
})
act('quorum', () => get('quorum'))
act('feed', () => feed(v('search')))
act('trace', () => trace(v('search')))
$('pick').onchange = () => (location.hash = v('pick'))
window.addEventListener('hashchange', navigate)
navigate()
health()
setInterval(health, 90000)

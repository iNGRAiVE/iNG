// Persistence Studio is our workspace for smaller files, messages and encrypted memories.
// Prepare locally, ask for consent, then write linked transactions with the user's wallet.

import { DRAFT_KEY } from './forge/pack.js';
import { IG2, reconstructStored } from './lib/ig2.js';
import { Connection, PublicKey, Transaction, TransactionInstruction } from '@solana/web3.js';
import { Buffer } from 'buffer';
const $ = (id) => document.getElementById(id),
  enc = new TextEncoder(),
  dec = new TextDecoder(),
  conn = new Connection(location.origin + '/api/rpc', {
    commitment: 'confirmed',
    wsEndpoint: 'wss://api.mainnet-beta.solana.com/',
    disableRetryOnRateLimit: true,
  }),
  MEMO = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'),
  MAIN = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d',
  LIMIT = IG2.rawLimit,
  CHUNK = IG2.chunkBytes,
  KEY = 'ig2-resume-v1';
let wallet,
  plan,
  download,
  busy = false;
const b64 = (x) => Buffer.from(x).toString('base64'),
  un64 = (x) => new Uint8Array(Buffer.from(x, 'base64')),
  hash = async (x) => Buffer.from(await crypto.subtle.digest('SHA-256', x)).toString('hex'),
  sig = (x) => typeof x === 'string' && /^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(x),
  join = (...parts) => {
    const b = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let i = 0;
    for (const p of parts) {
      b.set(p, i);
      i += p.length;
    }
    return b;
  },
  out = (id, s) => ($(id).textContent = s),
  log = (s) => out('progress', $('progress').textContent + s + '\n');
async function mainnet() {
  if ((await conn.getGenesisHash()) !== MAIN) throw Error('Mainnet verification failed');
}
async function connect() {
  wallet = window.phantom?.solana || window.solflare || window.solana;
  if (!wallet?.connect || !wallet.signTransaction)
    throw Error('Open in a Phantom or Solflare wallet browser');
  await wallet.connect();
  if (!wallet.publicKey) throw Error('Wallet not connected');
  out('connect', wallet.publicKey.toString().slice(0, 6) + '…');
  $('owner').value = wallet.publicKey.toString();
  return wallet.publicKey;
}
function providerKey() {
  if (!wallet?.publicKey) throw Error('Connect wallet first');
  return new PublicKey(wallet.publicKey.toString());
}
async function transform(data, kind) {
  const C = kind === 'gzip' ? CompressionStream : DecompressionStream,
    reader = new Blob([data]).stream().pipeThrough(new C('gzip')).getReader();
  let chunks = [],
    total = 0;
  try {
    while (true) {
      const r = await reader.read();
      if (r.done) break;
      total += r.value.length;
      if (total > LIMIT + 100) throw Error('Decoded data exceeds limit');
      chunks.push(r.value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return join(...chunks);
}
async function key(pass, salt) {
  if (pass.length < 12) throw Error('Passphrase must contain at least 12 characters');
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
    await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']),
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
async function encrypt(data, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  return join(
    salt,
    iv,
    new Uint8Array(
      await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(pass, salt), data),
    ),
  );
}
async function decrypt(data, pass) {
  if (data.length < 44) throw Error('Invalid encrypted record');
  return new Uint8Array(
    await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: data.slice(16, 28) },
      await key(pass, data.slice(0, 16)),
      data.slice(28),
    ),
  );
}
function sync() {
  const k = $('kind').value;
  $('filebox').hidden = k !== 'file';
  $('textbox').hidden = k === 'file';
  if (k === 'capsule') $('encrypt').checked = true;
  $('passbox').hidden = !$('encrypt').checked;
  plan = null;
  $('write').disabled = true;
}
for (const i of ['kind', 'encrypt']) $(i).addEventListener('change', sync);
for (const i of ['file', 'name', 'content', 'compress', 'pass'])
  $(i).addEventListener('input', () => {
    plan = null;
    $('write').disabled = true;
  });
function bind(id, fn, area) {
  $(id).onclick = async () => {
    if (busy) return;
    busy = true;
    try {
      await fn();
    } catch (e) {
      out(area, e?.message || 'Request failed');
    } finally {
      busy = false;
    }
  };
}
bind(
  'connect',
  async () => {
    await mainnet();
    await connect();
  },
  'network',
);
bind(
  'mywallet',
  async () => {
    $('owner').value = (wallet?.publicKey || (await connect())).toString();
  },
  'results',
);
(async () => {
  try {
    await mainnet();
    out('network', '● SOLANA MAINNET VERIFIED');
  } catch {
    out('network', 'MAINNET UNAVAILABLE — writing blocked');
  }
})();
function memoTx(payer, blockhash, memo) {
  return new Transaction({ feePayer: payer, recentBlockhash: blockhash }).add(
    new TransactionInstruction({ programId: MEMO, keys: [], data: Buffer.from(memo) }),
  );
}
function manifest(p, prev) {
  return [
    'IG2M',
    Math.ceil(p.length / CHUNK),
    p.length,
    p.hash,
    prev,
    b64(enc.encode(p.name)),
    b64(enc.encode(p.mime)),
    p.flags,
  ].join('|');
}
async function prepare() {
  await mainnet();
  if (!wallet?.publicKey) await connect();
  const payer = providerKey();
  let data, name, mime;
  const kind = $('kind').value;
  if (kind === 'file') {
    const f = $('file').files[0];
    if (!f || f.size > LIMIT) throw Error('Choose a file up to 16 KiB');
    data = new Uint8Array(await f.arrayBuffer());
    name = f.name;
    mime = f.type || 'application/octet-stream';
  } else {
    name = $('name').value.trim() || kind;
    let s = $('content').value;
    if (!s.trim()) throw Error('Enter content');
    if (kind === 'identity' || kind === 'ghost')
      s = JSON.stringify({ schema: 'ig2/' + kind, author: payer.toString(), name, content: s });
    data = enc.encode(s);
    mime = kind === 'identity' || kind === 'ghost' ? 'application/json' : kind === 'html' ? 'text/html' : 'text/plain';
    if (kind === 'html' && !/\.html?$/i.test(name)) name += '.html';
  }
  if (!data.length || data.length > LIMIT) throw Error('Artifact must be 1–16384 bytes');
  const original = data.length;
  name = Array.from(name).slice(0, 48).join('');
  if (enc.encode(name).length > 96) throw Error('Filename too long');
  mime = mime.slice(0, 80);
  let flags = '';
  if ($('compress').checked) {
    const g = await transform(data, 'gzip').catch(() => null);
    if (g && g.length < data.length) {
      data = g;
      flags += 'g';
    }
  }
  if ($('encrypt').checked || kind === 'capsule') {
    data = await encrypt(data, $('pass').value);
    flags += 'e';
  }
  const p = {
    data: b64(data),
    length: data.length,
    name,
    mime,
    flags: flags || 'n',
    hash: await hash(data),
    payer: payer.toString(),
    next: 0,
    prev: '-',
    pending: null,
  };
  const block = await conn.getLatestBlockhash();
  const sample = memoTx(payer, block.blockhash, manifest(p, '1'.repeat(88)));
  sample.serialize({ requireAllSignatures: false, verifySignatures: false });
  const f = await conn.getFeeForMessage(sample.compileMessage());
  if (f.value === null) throw Error('Fee estimation unavailable');
  p.fee = f.value * (Math.ceil(data.length / CHUNK) + 1);
  plan = p;
  $('write').disabled = false;
  out(
    'estimate',
    'Original: ' +
      original +
      ' bytes\nStored: ' +
      data.length +
      ' bytes / ' +
      p.flags +
      '\nSHA-256: ' +
      p.hash +
      '\nTransactions: ' +
      (Math.ceil(data.length / CHUNK) + 1) +
      '\nEstimated network fee: ' +
      p.fee / 1e9 +
      ' SOL (no service fee; may change)',
  );
}
bind('prepare', prepare, 'estimate');
const save = (p) => localStorage.setItem(KEY, JSON.stringify(p));
function b58(bytes) {
  let n = 0n;
  for (const b of bytes) n = n * 256n + BigInt(b);
  let s = '';
  const a = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  while (n) {
    s = a[Number(n % 58n)] + s;
    n /= 58n;
  }
  for (const b of bytes) {
    if (b !== 0) break;
    s = '1' + s;
  }
  return s;
}
async function finalStatus(signature) {
  for (let i = 0; i < 50; i++) {
    const s = (await conn.getSignatureStatuses([signature], { searchTransactionHistory: true }))
      .value[0];
    if (s?.err) throw Error('Transaction failed; saved checkpoint retained: ' + signature);
    if (s?.confirmationStatus === 'finalized') return;
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw Error(
    'Finality unresolved. Resume checks the same signature; do not send again blindly: ' +
      signature,
  );
}
async function readMemo(signature) {
  if (!sig(signature)) throw Error('Invalid signature');
  const t = await conn.getParsedTransaction(signature, {
    commitment: 'finalized',
    maxSupportedTransactionVersion: 0,
  });
  if (!t || !t.meta || t.meta.err) throw Error('Transaction unavailable or failed: ' + signature);
  const payer = t.transaction.message.accountKeys[0];
  if (!payer?.signer) throw Error('Missing fee-payer signature');
  const m = t.transaction.message.instructions.filter((i) => i.programId?.equals(MEMO));
  if (m.length !== 1 || typeof m[0].parsed !== 'string') throw Error('Invalid memo transaction');
  return { payer: payer.pubkey.toString(), memo: m[0].parsed };
}
async function send(p, memo) {
  await mainnet();
  const payer = providerKey();
  if (payer.toString() !== p.payer) throw Error('Wallet does not match saved engraving');
  const block = await conn.getLatestBlockhash('confirmed'),
    tx = memoTx(payer, block.blockhash, memo);
  const fee = await conn.getFeeForMessage(tx.compileMessage());
  if (fee.value === null || (await conn.getBalance(payer)) < fee.value)
    throw Error('Insufficient SOL or unavailable fee');
  const expectedMessage = Buffer.from(tx.serializeMessage());
  const signed = await wallet.signTransaction(tx);
  if (
    !signed.signature ||
    !Buffer.from(signed.serializeMessage()).equals(expectedMessage)
  )
    throw Error('Wallet changed transaction');
  const raw = signed.serialize();
  const signature = b58(signed.signature);
  const sim = await fetch('/api/rpc', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'simulateTransaction',
      params: [b64(raw), { encoding: 'base64', sigVerify: true, commitment: 'confirmed' }],
    }),
  }).then((r) => r.json());
  if (sim.error || !sim.result?.value || sim.result.value.err)
    throw Error('Simulation rejected transaction; nothing submitted');
  p.pending = { signature, memo, raw: b64(raw), lastValidBlockHeight: block.lastValidBlockHeight };
  save(p);
  const returned = await conn.sendRawTransaction(raw, { skipPreflight: false, maxRetries: 3 });
  if (returned !== signature) throw Error('RPC signature mismatch');
  await settle(p);
}
async function settle(p) {
  const q = p.pending;
  if (!q) return;
  // A retry may only rebroadcast the original signed bytes; never silently sign a replacement.
  if (q.raw) {
    const prior = (await conn.getSignatureStatuses([q.signature], {searchTransactionHistory:true})).value[0];
    if (!prior && (await conn.getBlockHeight('finalized')) <= q.lastValidBlockHeight) {
      const raw = un64(q.raw), tx = Transaction.from(raw);
      if (!tx.signature || b58(tx.signature) !== q.signature || !tx.verifySignatures() ||
          !Buffer.from(tx.serializeMessage()).equals(Buffer.from(memoTx(new PublicKey(p.payer),tx.recentBlockhash,q.memo).serializeMessage())))
        throw Error('Saved signed transaction is invalid');
      await conn.sendRawTransaction(raw,{skipPreflight:false,maxRetries:3}).catch(()=>{});
    }
    if (!prior && (await conn.getBlockHeight('finalized')) > q.lastValidBlockHeight)
      throw Error('Pending signature expired or unavailable. Inspect it in Explorer before abandoning; no replacement was signed: '+q.signature);
  }
  await finalStatus(q.signature);
  const tx = await readMemo(q.signature);
  if (tx.payer !== p.payer || tx.memo !== q.memo)
    throw Error('Confirmed transaction differs from checkpoint');
  p.prev = q.signature;
  p.next++;
  p.pending = null;
  save(p);
}
async function write(p, resume = false) {
  if (!navigator.locks) throw Error('Use a browser supporting Web Locks for safe mainnet writes');
  return navigator.locks.request('ingraive-mainnet-write',{ifAvailable:true}, async lock=>{if(!lock)throw Error('Another tab is writing');const saved=localStorage.getItem(KEY);if(resume){if(!saved)throw Error('Checkpoint no longer exists');const latest=JSON.parse(saved);if(latest.hash!==p.hash||latest.payer!==p.payer)throw Error('Checkpoint changed; inspect and resume again');return writeLocked(latest)}if(saved)throw Error('Another checkpoint exists; resume first');return writeLocked(p)});
}
async function writeLocked(p) {
  if (!$('consent').checked) throw Error('Confirm mainnet consent');
  await mainnet();
  if (!wallet?.publicKey) await connect();
  if (providerKey().toString() !== p.payer) throw Error('Use original wallet');
  const data = un64(p.data);
  if (data.length !== p.length || (await hash(data)) !== p.hash || data.length > LIMIT + 44)
    throw Error('Saved data integrity error');
  const n = Math.ceil(p.length / CHUNK);
  if (!Number.isInteger(p.next) || p.next < 0 || p.next > n + 1) throw Error('Invalid checkpoint');
  save(p);
  out('progress', 'Writing finalized mainnet records…\n');
  if (p.pending) {
    const expected = p.next < n ? ['IG2C', p.next, p.prev, b64(data.slice(p.next * CHUNK, (p.next + 1) * CHUNK))].join('|') : p.next === n ? manifest(p,p.prev) : null;
    if (p.pending.memo !== expected || !sig(p.pending.signature)) throw Error('Pending checkpoint does not match the next planned record');
    log('Checking pending signature ' + p.pending.signature);
    await settle(p);
  }
  while (p.next < n) {
    const i = p.next;
    log('Chunk ' + (i + 1) + ' / ' + n + ' — approve wallet');
    await send(p, ['IG2C', i, p.prev, b64(data.slice(i * CHUNK, (i + 1) * CHUNK))].join('|'));
    log('Finalized ' + p.prev);
  }
  if (p.next === n) {
    log('Seal manifest — approve wallet');
    await send(p, manifest(p, p.prev));
  }
  const verified = await recover(p.prev);
  if (verified.hash !== p.hash || verified.payer !== p.payer)
    throw Error('Post-write verification failed');
  localStorage.removeItem(KEY);
  plan = null;
  $('write').disabled = true;
  $('ref').value = p.prev;
  log('VERIFIED MANIFEST: ' + p.prev);
  $('publish-link').href='/network.html?publish='+encodeURIComponent(p.prev)+'#archive';
  $('publish-link').hidden=false;
  location.hash = 'recover';
  out('verification', 'Finalized and verified. Click Verify on chain to recover.');
}
bind(
  'write',
  async () => {
    if (!plan) throw Error('Prepare artifact first');
    if (localStorage.getItem(KEY)) throw Error('A saved write already exists. Resume it first.');
    await write(plan);
  },
  'progress',
);
bind(
  'resume',
  async () => {
    const s = localStorage.getItem(KEY);
    if (!s) throw Error('No saved write in this browser');
    await write(JSON.parse(s), true);
  },
  'progress',
);
// Keep the RPC/finality boundary here; the byte-level checks live in lib/ig2.js.
async function recover(ref) {
  await mainnet();
  return reconstructStored(ref, readMemo);
}
bind(
  'verify',
  async () => {
    download = null;
    $('download').disabled = true;
    out('preview', '');
    out('verification', 'Reading finalized chunks…');
    const r = await recover($('ref').value.trim());
    out(
      'verification',
      'VERIFIED STORED HASH: ' +
        r.hash +
        '\nAuthor wallet: ' +
        r.payer +
        '\nName: ' +
        r.name +
        '\nEncoding: ' +
        r.flags,
    );
    let data = r.data;
    if (r.flags.includes('e')) {
      try {
        data = await decrypt(data, $('decrypt').value);
      } catch {
        throw Error('Stored hash verified; decryption failed. Check passphrase.');
      }
    }
    if (r.flags.includes('g')) data = await transform(data, 'gunzip');
    if (data.length > LIMIT) throw Error('Decoded data exceeds limit');
    download = { ...r, data };
    $('download').disabled = false;
    if (r.mime === 'application/json' || r.mime.startsWith('text/'))
      out('preview', dec.decode(data).slice(0, 4000));
  },
  'verification',
);
$('download').onclick = () => {
  if (!download) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([download.data], { type: 'application/octet-stream' }));
  a.download = download.name.replace(/[^a-zA-Z0-9._ -]/g, '_') || 'artifact.bin';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
bind(
  'search',
  async () => {
    const owner = new PublicKey($('owner').value.trim()).toString();
    out('results', 'Searching finalized wallet history…');
    const res = await fetch('/api/archive?owner=' + encodeURIComponent(owner));
    const d = await res.json();
    if (!res.ok) throw Error(d.error || 'Archive unavailable');
    const el = $('results');
    el.replaceChildren();
    const p = document.createElement('p');
    p.textContent =
      'Scanned ' +
      d.scanned +
      ' recent wallet transactions. ' +
      d.records.length +
      ' candidate manifests; verify before trusting.';
    el.append(p);
    for (const r of d.records) {
      const div = document.createElement('div'),
        a = document.createElement('a');
      a.textContent = r.signature;
      a.href = 'https://explorer.solana.com/tx/' + r.signature;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      div.append(a);
      const b = document.createElement('button');
      b.textContent = 'RECOVER';
      b.onclick = () => {
        $('ref').value = r.signature;
        location.hash = 'recover';
        if (r.memo.includes('IG1M|')) location.href = '/#explorer?ref=' + r.signature;
      };
      div.append(document.createElement('br'), b);
      el.append(div);
    }
  },
  'results',
);
sync();

// A Forge handoff is only a local draft. The user still prepares, estimates and signs.
if(new URLSearchParams(location.search).get('forge')==='1'){
  try{const d=JSON.parse(sessionStorage.getItem(DRAFT_KEY)||'null');if(d&&typeof d.source==='string'&&enc.encode(d.source).length<=LIMIT){$('kind').value='html';$('name').value=String(d.name).slice(0,48);$('content').value=d.source;sync();sessionStorage.removeItem(DRAFT_KEY);out('estimate','Forge draft loaded. Prepare and estimate before signing.');}}catch{out('estimate','Forge draft unavailable; download and upload the HTML instead.')}
}
$('abandon').onclick=async()=>{if(busy)return;if(!navigator.locks){out('progress','Use a browser supporting Web Locks.');return}await navigator.locks.request('ingraive-mainnet-write',{ifAvailable:true},lock=>{if(!lock){out('progress','Another tab is writing');return}const raw=localStorage.getItem(KEY);if(!raw)return;const p=JSON.parse(raw);if(confirm('Abandon local checkpoint? Confirmed transactions remain on Solana and fees are not refunded. Inspect pending signature first: '+(p.pending?.signature||'none'))){localStorage.removeItem(KEY);plan=null;$('write').disabled=true;out('progress','Local checkpoint abandoned. Existing chain transactions remain.')}})};

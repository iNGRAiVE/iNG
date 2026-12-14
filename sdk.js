// The original IG1 protocol lives here. An engraving starts with bytes, not a URL; the manifest
// points back through the finalized chunks.

import { PublicKey, Transaction, TransactionInstruction } from '@solana/web3.js';
import { Buffer } from 'buffer';
export const MEMO = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'),
  LIMIT = 4096,
  CHUNK = 240;
export const MAINNET = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
const enc = new TextEncoder(),
  dec = new TextDecoder(),
  b64 = (b) => btoa(String.fromCharCode(...b)),
  un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)),
  sigOK = (s) => typeof s === 'string' && /^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(s);
export const sha256 = async (b) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b)), (x) =>
    x.toString(16).padStart(2, '0'),
  ).join('');
export async function send(connection, wallet, tx, extra = [], progress = () => {}) {
  if ((await connection.getGenesisHash()) !== MAINNET) throw Error('Wrong Solana network');
  if (!wallet.publicKey) throw Error('Connect a wallet first.');
  const payer = new PublicKey(wallet.publicKey.toString()),
    latest = await connection.getLatestBlockhash('confirmed');
  tx.feePayer = payer;
  tx.recentBlockhash = latest.blockhash;
  const fee = await connection.getFeeForMessage(tx.compileMessage(), 'confirmed');
  if (fee.value === null) throw Error('Cannot determine network fee');
  if (extra.length) tx.partialSign(...extra);
  progress('Network fee: ' + fee.value + ' lamports. Review the transaction in your wallet.');
  const signed = await wallet.signTransaction(tx);
  if (!signed.verifySignatures()) throw Error('Missing or invalid wallet signature');
  const signature = await connection.sendRawTransaction(signed.serialize(), {
    skipPreflight: false,
    maxRetries: 3,
    preflightCommitment: 'confirmed',
  });
  progress('Submitted: ' + signature);
  for (let i = 0; i < 90; i++) {
    const status = (
      await connection.getSignatureStatuses([signature], { searchTransactionHistory: true })
    ).value[0];
    if (status?.err) throw Error('Transaction failed: ' + signature);
    if (status?.confirmationStatus === 'finalized') return signature;
    if (!status && (await connection.getBlockHeight('confirmed')) > latest.lastValidBlockHeight)
      throw Error('Blockhash expired; check signature: ' + signature);
    await new Promise((r) => setTimeout(r, 1800));
  }
  throw Error('Confirmation pending; check explorer before retrying: ' + signature);
}
async function memo(connection, wallet, value, progress) {
  const data = Buffer.from(value, 'utf8');
  if (data.length > 500) throw Error('Memo exceeds protocol size limit');
  return send(
    connection,
    wallet,
    new Transaction().add(new TransactionInstruction({ keys: [], programId: MEMO, data })),
    [],
    progress,
  );
}
export async function engrave(
  connection,
  wallet,
  bytes,
  name = 'memory.bin',
  mime = 'application/octet-stream',
  progress = () => {},
) {
  if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > LIMIT)
    throw Error('Choose 1–4096 bytes.');
  if (enc.encode(name).length > 80 || enc.encode(mime).length > 64)
    throw Error('Filename or MIME type too long.');
  const hash = await sha256(bytes),
    count = Math.ceil(bytes.length / CHUNK),
    owner = wallet.publicKey?.toString();
  if (!owner) throw Error('Connect wallet first.');
  let last = '-';
  for (let i = 0; i < count; i++) {
    if (wallet.publicKey?.toString() !== owner) throw Error('Wallet changed.');
    progress('Confirm chunk ' + (i + 1) + '/' + count);
    last = await memo(
      connection,
      wallet,
      ['IG1C', i, last, b64(bytes.slice(i * CHUNK, (i + 1) * CHUNK))].join('|'),
      progress,
    );
    progress('Finalized chunk ' + (i + 1) + ': ' + last);
  }
  if (wallet.publicKey?.toString() !== owner) throw Error('Wallet changed.');
  const signature = await memo(
    connection,
    wallet,
    ['IG1M', count, bytes.length, hash, last, b64(enc.encode(name)), b64(enc.encode(mime))].join(
      '|',
    ),
    progress,
  );
  return { signature, hash, name, mime, size: bytes.length, count, owner };
}
async function get(connection, signature) {
  if (!sigOK(signature)) throw Error('Invalid transaction signature.');
  const tx = await connection.getParsedTransaction(signature, {
    commitment: 'finalized',
    maxSupportedTransactionVersion: 0,
  });
  if (!tx || !tx.meta || tx.meta.err)
    throw Error('Finalized successful transaction unavailable: ' + signature);
  const m = tx.transaction.message,
    owner = m.accountKeys[0];
  if (!owner?.signer) throw Error('Missing signer');
  const memo = m.instructions.find(
    (x) =>
      x.programId.toString() === MEMO.toString() &&
      typeof x.parsed === 'string' &&
      x.parsed.startsWith('IG1'),
  );
  if (!memo) throw Error('No iNGRAVE memo');
  return { owner: owner.pubkey.toString(), parts: memo.parsed.split('|') };
}
export async function retrieve(connection, signature, progress = () => {}) {
  if ((await connection.getGenesisHash()) !== MAINNET) throw Error('Wrong Solana network');
  const root = await get(connection, signature),
    p = root.parts;
  if (p.length !== 7 || p[0] !== 'IG1M') throw Error('Not a manifest');
  const count = Number(p[1]),
    size = Number(p[2]),
    hash = p[3];
  if (
    !Number.isInteger(size) ||
    size < 1 ||
    size > LIMIT ||
    count !== Math.ceil(size / CHUNK) ||
    !/^[a-f0-9]{64}$/.test(hash)
  )
    throw Error('Invalid manifest');
  const name = dec.decode(un64(p[5])),
    mime = dec.decode(un64(p[6]));
  let last = p[4];
  const bytes = new Uint8Array(size),
    seen = new Set();
  for (let i = count - 1; i >= 0; i--) {
    if (seen.has(last)) throw Error('Cycle detected');
    seen.add(last);
    progress('Reading chunk ' + (i + 1) + '/' + count);
    const item = await get(connection, last),
      a = item.parts;
    if (item.owner !== root.owner || a.length !== 4 || a[0] !== 'IG1C' || a[1] !== String(i))
      throw Error('Chunk verification failed');
    const payload = un64(a[3]);
    if (payload.length !== Math.min(CHUNK, size - i * CHUNK)) throw Error('Chunk length mismatch');
    bytes.set(payload, i * CHUNK);
    last = a[2];
  }
  if (last !== '-' || (await sha256(bytes)) !== hash) throw Error('SHA-256 verification failed');
  return { bytes, name, mime, hash, owner: root.owner, signature };
}

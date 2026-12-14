// Fragments should only become a memory again when the chain checks out. This module
// reconstructs stored bytes and refuses mismatched provenance or hashes.

import { Buffer } from 'buffer';

export const IG2 = Object.freeze({
  chunkBytes: 480,
  rawLimit: 16384,
  storedLimit: 16428,
});

const signaturePattern = /^[1-9A-HJ-NP-Za-km-z]{64,88}$/;
const digestPattern = /^[a-f0-9]{64}$/;
const encodings = new Set(['n', 'g', 'e', 'ge']);

function decodeBase64(value) {
  const bytes = Buffer.from(value, 'base64');
  if (bytes.toString('base64') !== value) {
    throw new Error('Non-canonical base64 in engraving');
  }
  return new Uint8Array(bytes);
}

export async function storedHash(bytes) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Buffer.from(digest).toString('hex');
}

export function parseManifest(memo) {
  if (typeof memo !== 'string') throw new Error('Missing manifest');
  const fields = memo.split('|');
  const [tag, countText, sizeText, hash, last, name, mime, flags] = fields;
  if (tag !== 'IG2M' || fields.length !== 8) {
    throw new Error('Not an IG2 manifest. For IG1 use the legacy explorer.');
  }

  const count = Number(countText);
  const size = Number(sizeText);
  if (
    !Number.isInteger(size) ||
    size < 1 ||
    size > IG2.storedLimit ||
    count !== Math.ceil(size / IG2.chunkBytes) ||
    String(count) !== countText ||
    String(size) !== sizeText ||
    !digestPattern.test(hash) ||
    !signaturePattern.test(last) ||
    !encodings.has(flags)
  ) {
    throw new Error('Invalid manifest bounds');
  }

  const decoder = new TextDecoder();
  const nameBytes = decodeBase64(name);
  const mimeBytes = decodeBase64(mime);
  if (nameBytes.length > 96 || mimeBytes.length > 320) {
    throw new Error('Metadata exceeds protocol bounds');
  }

  return {
    count,
    size,
    hash,
    last,
    flags,
    name: decoder.decode(nameBytes).slice(0, 100),
    mime: decoder.decode(mimeBytes).slice(0, 100),
  };
}

/**
 * Rebuild stored bytes from an IG2 manifest.
 * readMemo must supply finalized, successful, single-Memo transactions
 * with their verified fee-payer signer. Network checks belong to the caller.
 * This function does not decrypt or decompress.
 */
export async function reconstructStored(reference, readMemo) {
  if (!signaturePattern.test(reference)) throw new Error('Invalid signature');
  const root = await readMemo(reference);
  if (typeof root?.payer !== 'string' || !root.payer) {
    throw new Error('Missing manifest signer');
  }

  const manifest = parseManifest(root.memo);
  const bytes = new Uint8Array(manifest.size);
  const seen = new Set([reference]);
  let next = manifest.last;

  for (let index = manifest.count - 1; index >= 0; index--) {
    if (!signaturePattern.test(next)) throw new Error('Invalid chunk signature');
    if (seen.has(next)) throw new Error('Cycle in chunks');
    seen.add(next);

    const record = await readMemo(next);
    const fields = record?.memo?.split('|');
    if (
      record?.payer !== root.payer ||
      fields?.length !== 4 ||
      fields[0] !== 'IG2C' ||
      fields[1] !== String(index)
    ) {
      throw new Error('Chunk provenance mismatch');
    }

    const payload = decodeBase64(fields[3]);
    const offset = index * IG2.chunkBytes;
    if (payload.length !== Math.min(IG2.chunkBytes, manifest.size - offset)) {
      throw new Error('Invalid chunk size');
    }

    bytes.set(payload, offset);
    next = fields[2];
  }

  if (next !== '-' || (await storedHash(bytes)) !== manifest.hash) {
    throw new Error('Hash or chain mismatch');
  }

  return {
    data: bytes,
    hash: manifest.hash,
    payer: root.payer,
    name: manifest.name,
    mime: manifest.mime,
    flags: manifest.flags,
  };
}

// We test the reconstruction path with synthetic transactions so developers can check failure
// cases without a wallet, SOL or live RPC.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { IG2, parseManifest, reconstructStored, storedHash } from '../lib/ig2.js';

const ref = 'A'.repeat(88);
const first = 'B'.repeat(88);
const last = 'C'.repeat(88);
const payer = 'D'.repeat(44);
const b64 = (bytes) => Buffer.from(bytes).toString('base64');

async function fixture() {
  const data = Uint8Array.from({ length: IG2.chunkBytes + 1 }, (_, i) => i % 251);
  const hash = createHash('sha256').update(data).digest('hex');
  const records = new Map([
    [
      ref,
      {
        payer,
        memo: [
          'IG2M',
          2,
          data.length,
          hash,
          last,
          b64('memory.bin'),
          b64('application/octet-stream'),
          'n',
        ].join('|'),
      },
    ],
    [first, { payer, memo: ['IG2C', 0, '-', b64(data.slice(0, IG2.chunkBytes))].join('|') }],
    [last, { payer, memo: ['IG2C', 1, first, b64(data.slice(IG2.chunkBytes))].join('|') }],
  ]);
  const read = async (signature) => {
    if (!records.has(signature)) throw new Error('Transaction unavailable');
    return records.get(signature);
  };
  return { data, hash, records, read };
}

test('stored SHA-256 matches Node crypto', async () => {
  const f = await fixture();
  assert.equal(await storedHash(f.data), f.hash);
});

test('reconstructs linked chunks in their original byte order', async () => {
  const f = await fixture();
  const recovered = await reconstructStored(ref, f.read);
  assert.deepEqual(recovered.data, f.data);
  assert.equal(recovered.hash, f.hash);
  assert.equal(recovered.payer, payer);
  assert.equal(recovered.name, 'memory.bin');
  assert.equal(recovered.flags, 'n');
});

test('rejects a manifest outside the storage limit', async () => {
  const f = await fixture();
  const fields = f.records.get(ref).memo.split('|');
  fields[2] = String(IG2.storedLimit + 1);
  assert.throws(() => parseManifest(fields.join('|')), /bounds/);
});

test('rejects unsupported encoding flags', async () => {
  const f = await fixture();
  assert.throws(() => parseManifest(f.records.get(ref).memo.replace(/\|n$/, '|x')), /bounds/);
});

test('rejects a different chunk signer', async () => {
  const f = await fixture();
  f.records.get(first).payer = 'E'.repeat(44);
  await assert.rejects(reconstructStored(ref, f.read), /provenance/);
});

test('rejects reversed or incorrect chunk indexes', async () => {
  const f = await fixture();
  f.records.get(last).memo = f.records.get(last).memo.replace('IG2C|1|', 'IG2C|0|');
  await assert.rejects(reconstructStored(ref, f.read), /provenance/);
});

test('rejects a cycle', async () => {
  const f = await fixture();
  f.records.get(last).memo = f.records.get(last).memo.replace(first, last);
  await assert.rejects(reconstructStored(ref, f.read), /Cycle/);
});

test('rejects a corrupted payload of the correct length', async () => {
  const f = await fixture();
  f.records.get(last).memo = ['IG2C', 1, first, b64(Uint8Array.of(255))].join('|');
  await assert.rejects(reconstructStored(ref, f.read), /Hash or chain mismatch/);
});

test('rejects incorrect chunk length', async () => {
  const f = await fixture();
  f.records.get(last).memo += 'AAAA';
  await assert.rejects(reconstructStored(ref, f.read), /base64|chunk size/);
});

test('rejects a non-terminal predecessor', async () => {
  const f = await fixture();
  f.records.get(first).memo = f.records.get(first).memo.replace('|-|', '|' + last + '|');
  await assert.rejects(reconstructStored(ref, f.read), /Hash or chain mismatch/);
});

test('rejects missing transactions', async () => {
  const f = await fixture();
  f.records.delete(last);
  await assert.rejects(reconstructStored(ref, f.read), /unavailable/);
});

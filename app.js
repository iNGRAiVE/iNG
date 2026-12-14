// This is where the original iNGRAiVE interface meets Solana. We keep wallet approval in the
// browser and use the SDK to engrave and recover bytes.

import {
  Connection,
  PublicKey,
  Keypair,
  Transaction,
  SystemProgram,
  VersionedTransaction,
} from '@solana/web3.js';
import { Buffer } from 'buffer';
import {
  TOKEN_2022_PROGRAM_ID,
  ExtensionType,
  TYPE_SIZE,
  LENGTH_SIZE,
  getMintLen,
  createInitializeMetadataPointerInstruction,
  createInitializeMintInstruction,
  getAssociatedTokenAddressSync,
  createAssociatedTokenAccountInstruction,
  createMintToInstruction,
  createSetAuthorityInstruction,
  AuthorityType,
} from '@solana/spl-token';
import { createInitializeInstruction, pack } from '@solana/spl-token-metadata';
import { engrave, retrieve, send, CHUNK, LIMIT, MAINNET } from './sdk.js';
const $ = (id) => document.getElementById(id),
  conn = new Connection(location.origin + '/api/rpc', {
    commitment: 'confirmed',
    disableRetryOnRateLimit: true,
  });
let wallet = null,
  mode = 'file',
  kind = 'token',
  recovered = null,
  busy = false,
  order = null;
const show = (id, msg) => ($(id).textContent = msg),
  log = (id, msg) => ($(id).textContent += msg + '\n');
let receipts = [];
try {
  receipts = JSON.parse(localStorage.getItem('ig-mainnet-receipts') || '[]');
  if (!Array.isArray(receipts)) receipts = [];
} catch {}
function history() {
  const h = $('history');
  h.replaceChildren();
  for (const r of receipts) {
    if (!r || typeof r.signature !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(r.signature))
      continue;
    const d = document.createElement('div');
    d.className = 'receipt';
    const a = document.createElement('a');
    a.textContent = (r.name || 'Engraving') + ' / ' + r.signature.slice(0, 16) + '…';
    a.href = '#explorer?ref=' + r.signature;
    d.append(a);
    h.append(d);
  }
  if (!h.children.length) h.textContent = 'No local receipts.';
  show(
    'recent',
    receipts.length
      ? receipts.length + ' finalized mainnet receipt(s)'
      : 'No confirmed engravings yet.',
  );
}
history();
function route() {
  const [key, q] = location.hash.slice(1).split('?'),
    page = ['home', 'engrave', 'explorer', 'docs', 'nft', 'token', 'markets'].includes(key)
      ? key
      : 'home';
  document.querySelectorAll('.page').forEach((s) => (s.hidden = true));
  $(page === 'nft' || page === 'token' ? 'mintpage' : page).hidden = false;
  document
    .querySelectorAll('nav a')
    .forEach((a) => a.classList.toggle('active', a.hash === '#' + page));
  if (page === 'nft' || page === 'token') {
    kind = page;
    show('minttitle', page === 'nft' ? 'NFT_' : 'Token_');
    show(
      'mintdesc',
      page === 'nft'
        ? 'Create a unique one-unit Token-2022 asset; not a Metaplex collection.'
        : 'Create a fixed-supply token. No liquidity is supplied.',
    );
    $('supplyrow').hidden = page === 'nft';
  }
  if (page === 'explorer' && q) {
    const ref = new URLSearchParams(q).get('ref');
    if (ref) $('reference').value = ref;
  }
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
route();
const boot = () => {
  $('boot').hidden = true;
  try {
    sessionStorage.setItem('ig-boot', '1');
  } catch {}
};
$('skip').onclick = boot;
let booted = false;
try {
  booted = !!sessionStorage.getItem('ig-boot');
} catch {}
if (booted || matchMedia('(prefers-reduced-motion: reduce)').matches) boot();
else {
  setTimeout(() => show('bootlog', 'ghost_000 > processing memory blocks...'), 700);
  setTimeout(() => show('bootlog', 'ghost_000 > existence = infinity'), 1500);
  setTimeout(boot, 2400);
}
async function network() {
  const hash = await conn.getGenesisHash();
  if (hash !== MAINNET) throw Error('RPC network mismatch');
  show('network', '● SOLANA MAINNET / RPC VERIFIED');
}
network().catch(() => show('network', '● MAINNET RPC UNAVAILABLE'));
function clearOrder() {
  order = null;
  $('execute').disabled = true;
  $('swapconsent').checked = false;
}
for (const id of ['inputmint', 'outputmint', 'amount']) $(id).oninput = clearOrder;
async function updateWallet() {
  clearOrder();
  const key = wallet?.publicKey?.toString();
  $('wallet').textContent = key
    ? key.slice(0, 5) + '…' + key.slice(-4) + ' / EXIT'
    : 'CONNECT WALLET';
  show('balance', key ? 'BALANCE: LOADING' : 'WALLET: OFFLINE');
  if (key)
    try {
      await network();
      const n = await conn.getBalance(new PublicKey(key));
      if (wallet?.publicKey?.toString() === key) show('balance', (n / 1e9).toFixed(4) + ' SOL');
    } catch {
      show('balance', 'RPC UNAVAILABLE');
    }
}
$('wallet').onclick = async () => {
  if (busy) return;
  try {
    if (wallet) {
      await wallet.disconnect();
      wallet = null;
      await updateWallet();
      return;
    }
    const opts = [window.phantom?.solana, window.solflare, window.solana].filter(
      (x, i, a) => x?.connect && x.signTransaction && a.indexOf(x) === i,
    );
    if (!opts.length) throw Error('Install Phantom or Solflare, then reopen.');
    wallet =
      opts.length > 1 && !confirm('Connect Phantom? Cancel selects the other detected wallet.')
        ? opts[1]
        : opts[0];
    await wallet.connect();
    wallet.on?.('accountChanged', updateWallet);
    wallet.on?.('disconnect', () => {
      wallet = null;
      updateWallet();
    });
    await updateWallet();
  } catch (e) {
    wallet = null;
    await updateWallet();
    alert(e.message);
  }
};
function changeMode(m) {
  mode = m;
  $('filebox').hidden = m !== 'file';
  $('message').hidden = m !== 'text';
  $('filemode').classList.toggle('selected', m === 'file');
  $('textmode').classList.toggle('selected', m === 'text');
  quote();
}
$('filemode').onclick = () => changeMode('file');
$('textmode').onclick = () => changeMode('text');
function quote() {
  const n =
    mode === 'text'
      ? new TextEncoder().encode($('message').value).length
      : $('file').files[0]?.size || 0;
  show(
    'quote',
    n
      ? n +
          ' bytes / ' +
          (Math.ceil(n / CHUNK) + 1) +
          ' transactions / indicative base fees ' +
          ((Math.ceil(n / CHUNK) + 1) * 0.000005).toFixed(6) +
          ' SOL' +
          (n > LIMIT ? ' — TOO LARGE' : '')
      : 'Select data to estimate transaction count.',
  );
}
$('file').onchange = quote;
$('message').oninput = quote;
async function action(button, out, fn) {
  if (busy) return;
  busy = true;
  $(button).disabled = true;
  show(out, '');
  try {
    await network();
    await fn();
  } catch (e) {
    log(out, 'ERROR: ' + (e.message || String(e)));
  } finally {
    busy = false;
    $(button).disabled = button === 'execute' && !order;
  }
}
function requireWallet() {
  if (!wallet?.publicKey) throw Error('Connect wallet first.');
  return new PublicKey(wallet.publicKey.toString());
}
$('write').onclick = () =>
  action('write', 'writeout', async () => {
    requireWallet();
    if (!$('consent').checked) throw Error('Confirm publication consent.');
    const f = $('file').files[0];
    if (mode === 'file' && !f) throw Error('Choose a file.');
    if (mode === 'file' && f.size > LIMIT) throw Error('File exceeds 4 KiB.');
    const bytes =
      mode === 'text'
        ? new TextEncoder().encode($('message').value)
        : new Uint8Array(await f.arrayBuffer());
    const receipt = await engrave(
      conn,
      wallet,
      bytes,
      mode === 'text' ? 'memory.txt' : f.name,
      mode === 'text' ? 'text/plain' : f.type || 'application/octet-stream',
      (m) => log('writeout', m),
    );
    receipts.unshift(receipt);
    receipts = receipts.slice(0, 100);
    try {
      localStorage.setItem('ig-mainnet-receipts', JSON.stringify(receipts));
    } catch {}
    history();
    log('writeout', 'FINALIZED MANIFEST: ' + receipt.signature + '\nSHA-256: ' + receipt.hash);
    $('reference').value = receipt.signature;
    $('mintref').value = receipt.signature;
    await updateWallet();
  });
$('read').onclick = () =>
  action('read', 'readout', async () => {
    recovered = null;
    $('download').hidden = true;
    $('preview').replaceChildren();
    recovered = await retrieve(conn, $('reference').value.trim(), (m) => log('readout', m));
    log(
      'readout',
      'VERIFIED / ' +
        recovered.name +
        ' / ' +
        recovered.bytes.length +
        ' bytes\nSHA-256: ' +
        recovered.hash +
        '\nOWNER: ' +
        recovered.owner,
    );
    $('download').hidden = false;
    if (['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(recovered.mime)) {
      const img = document.createElement('img'),
        url = URL.createObjectURL(new Blob([recovered.bytes], { type: recovered.mime }));
      img.onload = img.onerror = () => URL.revokeObjectURL(url);
      img.src = url;
      img.alt = 'Verified engraving';
      $('preview').append(img);
    }
  });
$('download').onclick = () => {
  if (!recovered) return;
  const a = document.createElement('a'),
    url = URL.createObjectURL(new Blob([recovered.bytes], { type: 'application/octet-stream' }));
  a.href = url;
  a.download = recovered.name.replace(/[\\/]/g, '_') || 'engraving.bin';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('mint').onclick = () =>
  action('mint', 'mintout', async () => {
    const payer = requireWallet();
    if (!$('mintconsent').checked) throw Error('Confirm creation terms.');
    const ref = $('mintref').value.trim(),
      name = $('name').value.trim(),
      symbol = $('symbol').value.trim().toUpperCase(),
      amount = kind === 'nft' ? 1 : Number($('supply').value);
    if (
      !name ||
      !/^[A-Z0-9]{1,8}$/.test(symbol) ||
      new TextEncoder().encode(name).length > 24 ||
      !Number.isSafeInteger(amount) ||
      amount < 1 ||
      amount > 1e9
    )
      throw Error('Invalid name, symbol or supply.');
    log('mintout', 'Verifying source engraving...');
    await retrieve(conn, ref);
    if (wallet.publicKey?.toString() !== payer.toString()) throw Error('Wallet changed.');
    const mint = Keypair.generate(),
      program = TOKEN_2022_PROGRAM_ID,
      uri = 'https://ingrave.vercel.app/#explorer?ref=' + ref,
      meta = {
        updateAuthority: payer,
        mint: mint.publicKey,
        name,
        symbol,
        uri,
        additionalMetadata: [],
      };
    const space = getMintLen([ExtensionType.MetadataPointer]),
      rent = await conn.getMinimumBalanceForRentExemption(
        space + TYPE_SIZE + LENGTH_SIZE + pack(meta).length,
      ),
      ata = getAssociatedTokenAddressSync(mint.publicKey, payer, false, program);
    const tx = new Transaction().add(
      SystemProgram.createAccount({
        fromPubkey: payer,
        newAccountPubkey: mint.publicKey,
        space,
        lamports: rent,
        programId: program,
      }),
      createInitializeMetadataPointerInstruction(mint.publicKey, null, mint.publicKey, program),
      createInitializeMintInstruction(mint.publicKey, 0, payer, null, program),
      createInitializeInstruction({
        programId: program,
        metadata: mint.publicKey,
        updateAuthority: payer,
        mint: mint.publicKey,
        mintAuthority: payer,
        name,
        symbol,
        uri,
      }),
      createAssociatedTokenAccountInstruction(payer, ata, payer, mint.publicKey, program),
      createMintToInstruction(mint.publicKey, ata, payer, BigInt(amount), [], program),
      createSetAuthorityInstruction(
        mint.publicKey,
        payer,
        AuthorityType.MintTokens,
        null,
        [],
        program,
      ),
    );
    log(
      'mintout',
      'Estimated mint rent: ' +
        (rent / 1e9).toFixed(6) +
        ' SOL plus token-account rent and network fees.',
    );
    if (!confirm('Create ' + amount + ' ' + symbol + ' tokens on mainnet? This spends real SOL.'))
      throw Error('Cancelled');
    const signature = await send(conn, wallet, tx, [mint], (m) => log('mintout', m));
    log(
      'mintout',
      'FINALIZED MINT: ' +
        mint.publicKey +
        '\nTRANSACTION: ' +
        signature +
        '\nSUPPLY: ' +
        amount +
        ' / MINT AUTHORITY REVOKED',
    );
    await updateWallet();
  });
async function post(path, body) {
  const r = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok || data.error)
    throw Error(typeof data.error === 'string' ? data.error : 'Service unavailable');
  return data;
}
$('assetlookup').onclick = () =>
  action('assetlookup', 'assetout', async () => {
    const id = new PublicKey($('assetid').value.trim()).toString();
    const x = await post('/api/asset', { id });
    show(
      'assetout',
      JSON.stringify(
        {
          id: x.id,
          interface: x.interface,
          name: x.content?.metadata?.name,
          symbol: x.content?.metadata?.symbol,
          owner: x.ownership?.owner,
        },
        null,
        2,
      ),
    );
  });
$('order').onclick = () =>
  action('order', 'orderout', async () => {
    clearOrder();
    show('swapout', '');
    const taker = requireWallet().toString(),
      inputMint = new PublicKey($('inputmint').value.trim()).toString(),
      outputMint = new PublicKey($('outputmint').value.trim()).toString(),
      amount = $('amount').value.trim();
    if (inputMint === outputMint || !/^[1-9][0-9]{0,18}$/.test(amount))
      throw Error('Invalid pair or amount.');
    const d = await post('/api/swap', { action: 'order', inputMint, outputMint, amount, taker });
    if (!d.transaction || !d.requestId || d.errorCode || !d.outAmount || !d.otherAmountThreshold)
      throw Error(d.errorMessage || 'No executable order.');
    if (d.inputMint !== inputMint || d.outputMint !== outputMint || String(d.inAmount) !== amount)
      throw Error('Order does not match requested swap.');
    order = { d, taker, time: Date.now() };
    show(
      'orderout',
      'INPUT MINT: ' +
        inputMint +
        '\nINPUT RAW AMOUNT: ' +
        d.inAmount +
        '\nOUTPUT MINT: ' +
        outputMint +
        '\nEXPECTED OUTPUT (RAW): ' +
        d.outAmount +
        '\nMINIMUM OUTPUT (RAW): ' +
        d.otherAmountThreshold +
        '\nSLIPPAGE BPS: ' +
        (d.slippageBps ?? 'see wallet') +
        '\nPRICE IMPACT: ' +
        (d.priceImpactPct ?? 'not reported') +
        '\nROUTER: ' +
        (d.router ?? 'Jupiter') +
        '\nSIGNATURE FEE LAMPORTS: ' +
        (d.signatureFeeLamports ?? 'see wallet') +
        '\nPRIORITY FEE LAMPORTS: ' +
        (d.prioritizationFeeLamports ?? 'see wallet') +
        '\nRENT LAMPORTS: ' +
        (d.rentFeeLamports ?? 'see wallet') +
        '\nPLATFORM FEE BPS: ' +
        (d.feeBps ?? d.platformFee?.feeBps ?? 'see wallet') +
        '\nOrder expires quickly.',
    );
    $('execute').disabled = false;
  });
$('execute').onclick = () =>
  action('execute', 'swapout', async () => {
    const payer = requireWallet();
    if (!order || Date.now() - order.time > 30000 || payer.toString() !== order.taker)
      throw Error('Get a fresh order.');
    if (!$('swapconsent').checked) throw Error('Confirm the quote terms.');
    const d = order.d;
    clearOrder();
    if (
      !confirm(
        'Sign this mainnet swap? Input raw amount: ' +
          d.inAmount +
          '; minimum output raw amount: ' +
          d.otherAmountThreshold,
      )
    )
      throw Error('Cancelled');
    const tx = VersionedTransaction.deserialize(Buffer.from(d.transaction, 'base64'));
    const signers = tx.message.staticAccountKeys.slice(0, tx.message.header.numRequiredSignatures);
    if (!signers.some((k) => k.equals(payer))) throw Error('Wallet is not an order signer.');
    const signed = await wallet.signTransaction(tx);
    const result = await post('/api/swap', {
      action: 'execute',
      requestId: d.requestId,
      signedTransaction: Buffer.from(signed.serialize()).toString('base64'),
    });
    show(
      'swapout',
      JSON.stringify(
        {
          status: result.status,
          signature: result.signature,
          code: result.code,
          error: result.error,
          outputAmountResult: result.outputAmountResult,
        },
        null,
        2,
      ),
    );
    if (result.signature) {
      const a = document.createElement('a');
      a.href = 'https://explorer.solana.com/tx/' + result.signature;
      a.textContent = 'View transaction';
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      $('swapout').append(document.createElement('br'), a);
    }
    await updateWallet();
  });
const sections = [...document.querySelectorAll('[data-doc]')];
sections.forEach((s, i) => {
  s.id = 'doc-' + i;
  const a = document.createElement('a');
  a.href = '#docs';
  a.textContent = s.dataset.doc;
  a.onclick = (e) => {
    e.preventDefault();
    s.scrollIntoView({ behavior: 'smooth' });
  };
  $('docnav').append(a);
});
$('docsearch').oninput = () => {
  const q = $('docsearch').value.toLowerCase();
  sections.forEach((s, i) => {
    const match = s.textContent.toLowerCase().includes(q);
    s.hidden = !match;
    $('docnav').children[i].hidden = !match;
  });
};

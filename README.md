<div align="center">
  <img src="./public/portrait.webp" alt="The iNGRAiVE ghost, half human and half digital skull" width="260" />

  <h1>iNGRAiVE_</h1>
  <p><strong>The internet forgets. We build technology that remembers.</strong></p>

  <p><a href="https://ingraive.tech">Enter iNGRAiVE</a> · <a href="https://www.ingraive.tech/studio.html">Persistence Studio</a> · <a href="https://x.com/ingraive">@ingraive</a></p>

  <img src="https://img.shields.io/badge/network-Solana%20mainnet-9af78d?style=flat-square&labelColor=101510" alt="Solana mainnet" />
  <img src="https://img.shields.io/badge/core-JavaScript-9af78d?style=flat-square&labelColor=101510" alt="JavaScript" />
</div>

```text
> memory.init
> fragment.chain
> integrity.verify
> existence.return_
```

## Why iNGRAiVE exists

A file stored behind a URL is only as durable as the service hosting it. iNGRAiVE takes a different approach: engrave the bytes themselves into linked Solana transactions, then retrieve and verify them from a manifest signature.

Artwork, code, small files and memories can be preserved without relying on a single file-hosting service. The goal is digital persistence, not another interface for launching tokens alone.

## What is running today

| Capability | Implementation |
| --- | --- |
| Engrave and reconstruct | Linked SPL Memo transactions; IG1 and IG2 |
| Integrity | Finalized transactions, linked chunks, common signer, SHA-256 |
| Persistence Studio | Up to 16 KiB of input, optional gzip and local AES-GCM encryption |
| Digital assets | Fixed-supply Token-2022 assets with engraving references |
| Wallet control | User signs transactions; no custody of private keys |
| Archive | Recent wallet-scoped manifest discovery |
| Swaps | Jupiter integration for assets with available routes |

**No permanent-storage guarantee is made:** historical retrieval depends on archival RPC access and continued network availability. Encrypted records expose their public metadata; a passphrase is required to recover plaintext.

## The path of a memory

```mermaid
flowchart LR
    A[Original bytes] --> B[Optional encode / encrypt]
    B --> C[Linked Memo chunks]
    C --> D[Manifest signature]
    D --> E[Verify and reconstruct]
    E --> F[Original data or encrypted payload]
```

The manifest is the retrieval reference. IG2 hashes the stored bytes before decryption or decompression. A token is a separate asset; its metadata can reference an engraving.

## Work with the code

The core is JavaScript ES modules. HTML and CSS are kept for the interface rather than introducing a heavier framework. The application uses Vite, Solana Web3.js and server-side Vercel functions.

```sh
npm install
npm test
npm run build
npm run dev
```

For local development with API functions, use `vercel dev` after setting up your own environment. Never put credentials in client-side code or in Git. See [environment configuration](.env.example).

### Repository map

| Path | Purpose |
| --- | --- |
| `app.js` | Original mainnet app, assets and swap interface |
| `studio.js` | Persistence Studio wallet and engraving workflow |
| `sdk.js` | IG1 transaction and retrieval SDK |
| `lib/ig2.js` | Reusable IG2 manifest parsing and byte reconstruction |
| `test/` | Offline protocol regression tests |
| `api/` | Server-side RPC, verification, archive, asset and swap routes |
| `public/` | Artwork, visual effects and protocol references |
| `docs/` | Architecture, local setup and security boundaries |

Read the [IG2 wire format](public/protocol-v2.txt) and [architecture notes](docs/architecture.md).

## Security and scope

Mainnet writes cost SOL and require the user's authorization. There is no independent security audit yet. This repository uses existing Solana programs, not a deployed custom iNGRAiVE smart contract. The archive is not a global index, and automatic timed decryption, guaranteed liquidity and a full NFT collection launchpad are not implemented.

Do not engrave plaintext that you would not want publicly accessible. Test with small, non-sensitive inputs and inspect all wallet requests.

---

<div align="center"><strong>Preserve. Verify. Reconstruct. Exist._</strong><br />Built for the persistent internet.</div>

## V3.1 / The Persistent Web

Explore [Archive, Source, Signal and Ghost Arcade](https://ingraive.tech/network.html). The [V3.1 architecture notes](docs/v3.1.md) explain opt-in indexing, local recovery and sandbox limitations. GHOST//RUNNER is a reference build; engraving it requires a wallet transaction.

## V3.2 / Beyond the Server

[Ghost Forge](https://ingraive.tech/forge.html) · [V3.2 architecture and limits](docs/v3.2.md). Build a portable HTML artifact, preview it in isolation and hand it to Studio for wallet-authorized engraving.

## Core V3 / release 3.3

[Protocol and limits](docs/core-v3.md) · [Persistence Studio](https://ingraive.tech/studio.html). Indexed fragments, bounded parallel recovery and portable multi-file bundles. Legacy records remain readable.

## ECHO / 3.4

[Revision explorer](https://ingraive.tech/echo.html) · [Protocol](docs/echo.md). Wallet-signed immutable lineage pointers for IG2/IG3 engravings, with independent recovery links.

## NEXUS / 3.5

[Discovery and creator profiles](https://ingraive.tech/nexus.html) · [IGN1 specification](docs/nexus.md). Wallet-authored profiles, project records, collections and direct recovery links. Browse the existing opt-in archive or trace a creator's recent on-chain metadata.

## PHANTOM / 3.6

[Standalone recovery client](https://www.ingraive.tech/phantom.html) · [SDK 2.0](https://www.ingraive.tech/phantom-sdk.mjs) · [Node CLI](https://www.ingraive.tech/phantom-cli.mjs) · [Recovery notes](docs/phantom.md). Download the client while the site is available and recover IG2/IG3 data directly through your own archival Solana RPC.

## GENESIS_
See [GENESIS](docs/genesis.md) for the Meteora DBC mainnet launch flow, optional first buy, and CORE receipt preservation. No guaranteed liquidity, legal asset backing or independent authentication.


## GHOSTWORLD V5 / NEXUS PROTOCOL_
[Protocol workspace](https://www.ingraive.tech/protocol.html) · [TERMINAL V5.1](https://www.ingraive.tech/terminal.html). See [terminal architecture](docs/terminal.md) for supported execution and limitations.


## SENTINEL V5.2_
[On-chain intelligence](https://www.ingraive.tech/sentinel.html) · [Architecture](docs/sentinel.md).
## SDK 1.0–1.4 / ACCESS, REVENUE, VEIL, CIPHER, SOVEREIGN
[Developer portal](https://www.ingraive.tech/developers.html) · [SDK guide](public/sdk-guide.txt). Release candidate: local hybrid encryption and wallet-linked public identities, authenticated metered mainnet reads, portable encrypted envelopes and a hosted ciphertext inbox. Billing requires explicit treasury and price configuration. No automatic distributions or registry publication. No independent security audit.

## ZERO WORLD 2.0 RC
[Workspace](https://www.ingraive.tech/zero-world.html) · [SDK guide](public/zero-sdk-guide.txt). Encrypted vault, portable agent identities, signed read-only mandates, local challenge proofs, visible-page mainnet observations and opt-in public manifest registry. No autonomous spending, deployed policy contract, general-purpose ZK, TEE or MPC integration.

## AFTERLIFE / CORE V4 RC
[Workspace](https://www.ingraive.tech/afterlife.html) · [Format](public/afterlife-spec.txt). IGA1 segmented self-contained HTML packages up to 1 MiB, independent IG1/2/3 recovery, isolated runtime and original REVENANT game. User-funded publication and real on-chain game recovery remain unverified.

## ALETHEIA verification RC
[Workspace](https://www.ingraive.tech/aletheia.html) · [SDK specification](public/aletheia-spec.txt). Direct mainnet record reconstruction, provider corroboration, portable optionally wallet/PQ-signed passports, SOVEREIGN identity and ZERO WORLD mandate checks. RPC-dependent finality, local evidence index, no cross-chain light client or attested execution.

## ORIGIN 1.0 RC
[Workspace](https://www.ingraive.tech/origin.html) · [Specification](public/origin-spec.txt). Local SHA-256, wallet-approved mainnet Memo commitments, optional anchored ML-DSA proof certificates, exact-byte matching and same-wallet lineage. Files are not uploaded. Not a legal ownership registry.


## GHOST OS / SOVEREIGN NETWORK RC1
[Workspace](https://www.ingraive.tech/sovereign.html) · [API spec](public/sovereign-spec.txt) · [ATLAS](https://www.ingraive.tech/sovereign.html#atlas). Twelve integrated modules: evidence discovery, wallet/PQ-signed agent registration, encrypted state and independent blackout reader, recipient and amount reservation policy, USDC-funded encrypted memory exchange, local private analysis, signed task receipts, distributed task board, SPECTRE threshold observations and signed software manifests. All wallet and agent secrets remain client-side. Mainnet transactions are explicit wallet-approved direct transfers, not escrow. No on-chain mandate contract, x402 facilitator, remote attested compute or independent audit. SPECTRE daily scheduled scans are bounded to ten watches per invocation plus manual/visible-page scanning.

## Archive Economy
[Workspace](https://www.ingraive.tech/recall.html) · [API specification](public/recall-spec.txt). Verified archive retrieval, x402 paid delivery with repeatable receipts, publisher listings, voluntary verified restoration rewards, bounded archive checks, signed manifest diff and encrypted handoffs. No escrow or exclusive access to public chain bytes.

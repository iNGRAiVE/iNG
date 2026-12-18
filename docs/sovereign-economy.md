# Sovereign Economy

Scope recorded for iNGRAiVE on 18 December 2026. Keep the release tied to the 24 announcements below. Use the existing mainnet project, preserve Phantom approvals and check live services before announcing availability. Open [the workspace](https://www.ingraive.tech/economy.html). The public health endpoints for economy, sovereign and recall report runtime dependencies. A successful build alone cannot establish settlement, availability of hardware, or safe deployment of a custom program.

| No. | Feature | Delivery and limits |
| --- | --- | --- |
| 01 | Payment Intents | Archive service, buyer, seller, hash, price ceiling and x402 order. Ten-minute acceptance window. Previously submitted payments remain reconcilable. |
| 02 | Agent Allowances | Squads v4 external configuration authority, one-time USDC cap on vault 0, one member and destination. Separate server mandates support expiry. The custom spending program still requires deployment. |
| 03 | Service Escrow | Public terms, two-of-three SPL multisig and seller evidence. Verify the finalized deposit before starting work. The app checks deadlines and proof for agreement proposals. Any two signers can move funds outside the app. |
| 04 | Metered Sessions | A paid order covers up to 100 combined archive checks and reads within 24 hours. Each usage receipt records cumulative allocation of the order price, without a second charge. |
| 05 | Batch Payments | Up to six USDC recipients, one atomic transaction with associated accounts, combined cap of 1,000 USDC. |
| 06 | Refund Receipts | Seller-initiated partial or full refunds to the original buyer. Uncertain sends remain locked. Reconcile to verify final token deltas. |
| 07 | Access Passes | Wallet challenge and payment lookup. A new purchase renews access. Refunds suspend access. Passes govern this service only. Public chain data stays public. |
| 08 | Multi-Asset Checkout | Existing Jupiter execution for a separate conversion to USDC before x402 approval. Review slippage and expiry. |
| 09 | Transaction Preflight | Unsigned legacy and v0 simulation, fees, account changes and instruction programs. State can change before execution. |
| 10 | Quorum Approvals | Fixed SPL token multisig, 2–5 signers. Exchange the same partial proposal with co-signers privately. An expired blockhash requires a fresh proposal. |
| 11 | Scoped Session Keys | Ephemeral tab key, one receipt, access or digest scope, 1–100 calls, expiry and revocation. No wallet transfer rights. |
| 12 | Treasury Splits | 10,000 basis points in total. Last recipient receives any rounding remainder. |
| 13 | Agent Passport | Wallet and ML-DSA identity verification, last ten execution receipts and up to 50 credentials. |
| 14 | Trust Attestations | Public issuer-signed claims with expiry. Issuer credibility needs independent review. |
| 15 | Revocation Feed | Public withdrawals and identity rotation. Session grant withdrawals stay private. |
| 16 | Content Licensing | One signed licence per listing and digest. Orders resolve terms as of creation. Usage restrictions depend on the parties. |
| 17 | Encrypted Delivery | Existing agent exchange with hybrid encryption, seller delivery, x402 and buyer decryption. |
| 18 | Mirror Mesh | User-supplied pinned file CID, two public IPFS gateways, SHA-256, publisher memo and verified download up to 64 MiB. Pinning remains external. |
| 19 | Storage Planner | Live base-fee lookup, IG3 chunk and page counts up to 64 KiB and a single memo option. |
| 20 | Checkpoint Scheduler | Tab-based encrypted JSON checkpoints and signed hash chain. A running tab and retained passphrase are necessary. |
| 21 | Compute Job Exchange | Public signed jobs, bids, selection, delivery, file checks, acceptance and manual payout. Providers execute work externally. |
| 22 | Attestation Gate | Existing verifier and encrypted client. No secret release without a configured worker and pinned independent verifier. |
| 23 | RPC Quorum | Genesis and common finalized block comparison. Bounded read fallback. Signing and submission stay on the primary endpoint. |
| 24 | Public Audit Trail | Search and trace public signed events, execution receipts and finalized job payouts. Private histories require a wallet session. |

## Using a pass from an application

Generate 32 random bytes as lowercase hexadecimal and save them server-side for a single login. Give the user that challenge and your HTTPS origin. The Access Passes panel returns a proof and signature. On your server send both to POST /api/economy with op set to verifyPass. Use the HTTPS result directly. Check the returned audience, nonce, expected service, digest and expiry. Atomically consume your challenge once. Reject reused nonces and client-supplied verification results. The signed challenge has a two-minute window.

## Release checks

Run npm run build. Use the index and the mobile selector. Check /api/economy?op=health, feed, plan with size 2560, quorum and unauthorized mine. Verify the official domain before signing. For funded acceptance use independent Phantom wallets and a controlled low-value order. Check finality for the payment, retrieval, metered use, revoked key, refund and replay rejection. Inspect recipient token balances and preserve the evidence. Check the actual Squads policy and multisig membership before funding. Never send a seed phrase or deployment key to the website.

Keep uncertain settlement records locked until the submitted signature has been checked. An expired transaction without definitive chain evidence needs operator review. No automatic reassignment of custody. See [infrastructure activation](./sovereign-activation.md) for the second independent MPC worker, TEE and custom mainnet policy deployment.

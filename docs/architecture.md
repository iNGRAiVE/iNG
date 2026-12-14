# Architecture / field notes

## Runtime boundaries

The original app and Persistence Studio are two Vite entry points. The browser owns the wallet interaction, encoding, user consent and signing. Vercel functions proxy selected RPC and external API requests using server-only environment variables.

No backend should receive a private wallet key or a Studio encryption passphrase.

## Protocol generations

- IG1: 240-byte chunks, 4,096-byte limit, seven-field manifest. The legacy SDK and /api/verify implement IG1.
- IG2: 480-byte chunks, 16,384-byte raw input cap, 16,428-byte stored cap, eight-field manifest. See [the wire format](../public/protocol-v2.txt).
- In both, chunks link backwards to earlier transaction signatures. The reader follows the manifest's last signature and reconstructs in forward byte order.

Verification must check network, finality, successful transactions, signer provenance, bounded lengths, link order, cycles and the stored SHA-256 hash. Encryption is optional and does not hide metadata.

## Verification module

The browser's readMemo function is responsible for finality and transaction/signer validation. The dependency-free (apart from Buffer) lib/ig2.js module then checks the manifest, chunk bounds, links and stored hash. Its reader dependency makes deterministic offline tests possible without a wallet or network calls. Run npm test to exercise valid reconstruction and failure cases.

## Operational limitations

RPC availability determines whether historical data can be recovered. Studio checkpoints are browser-local; an unresolved or expired pending signature needs careful inspection before retrying. Archive discovery scans recent transactions for a supplied wallet, not a global database. Tokens are not guaranteed to be liquid or listed anywhere.

## Development

Use Node.js 22 and npm. Run npm install, npm run build, or npm run dev. To exercise serverless functions locally, use Vercel CLI with environment values configured locally or in your own project. Never commit .env files.

The production domain is https://ingraive.tech. This source was imported from the deployed application; repository changes are not automatically live unless Git deployment integration is configured.

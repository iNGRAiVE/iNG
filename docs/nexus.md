# NEXUS / V3.5

iNGRAiVE NEXUS / IGN1 / experimental mainnet
A signed finalized SPL Memo: IGN1|base64url-without-padding(UTF-8 canonical JSON). JSON fields are serialized in order:
profile: kind,name,bio
project: kind,name,description,category,manifest,echo (empty if absent)
collection: kind,name,description,projects (array of 1–6 distinct project record signatures)
Name max 48 UTF-8 bytes for profile/collection, 64 for project. Bio and project description max 200 bytes, collection description max 96. Memo max 900 bytes including prefix; fewer references or shorter metadata may be necessary. Text is trimmed, control characters forbidden. Categories: website,game,app,art,media,source,artifact.
Reader verifies finalized successful single-Memo transaction and fee-payer signer. Project links must point to an earlier or same-slot IG2/IG3 manifest owned by the same signer; optional ECHO head must refer to that manifest and signer. Full file verification via Core recovery; full ancestry via ECHO. Publisher verifies full stored bytes and linked ECHO ancestry before signing. Collections can curate other creators' signed project records, without ownership claims. Each member is independently verifiable.
Global browse uses the existing opt-in Memory Network index (stored bytes cap 16,428). Creator lookup scans most recent 100 finalized wallet transactions and verifies up to 20 candidate NEXUS records. Direct signature links work beyond those limits, subject to archival RPC availability. New signed records are not automatically globally indexed. Metadata is public, immutable, self-declared; no real-world identity verification. No new database tables or proprietary contract. Wallet approves and pays mainnet fee, no NEXUS service fee. Pending signature saved locally before submission. No automatic retry. Funded-wallet tests and independent audit outstanding.

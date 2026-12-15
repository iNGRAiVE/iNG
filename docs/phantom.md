# PHANTOM / independent recovery

PHANTOM / V3.6 / recovery SDK 2.0
Read-only IG2 and IG3 recovery using user-selected HTTPS Solana RPCs. Up to three endpoints, checked against mainnet genesis; fallback on unavailable or invalid transaction results. Provider finality is trusted, not independently consensus verified. No wallet required. SHA-256 verifies stored bytes; AES-GCM and bounded gzip decoding supported. IG1 is not supported by PHANTOM.
Memory package iNGRAiVE-memory-v1 JSON: format,genesis,manifest,protocol,sha256,owner,echo,nexus. Optional references are empty strings when absent. Import verifies against reconstructed bytes and matching ECHO/NEXUS records. A package is a locator, not a data backup. Keep original or recovered bytes and encryption key separately. Never includes RPC credentials, passphrases or private keys.
Download phantom.html and open locally in a modern browser with Web Crypto and DecompressionStream. Use HTTPS RPCs permitting browser CORS. Otherwise use Node 22+ CLI:
PHANTOM_RPC="https://your-rpc" node phantom-cli.mjs MANIFEST output.bin memory.ig.json
Or use memory.ig.json as first argument. PHANTOM_PASSPHRASE for encrypted data; PHANTOM_STORED=1 for raw verified stored bytes. Output files are never overwritten.
SDK: import {createReader,recover,decodeStored} from './phantom-sdk.mjs'; const r=await recover(createReader(['https://api.mainnet-beta.solana.com']),{manifest:'YOUR_SIGNATURE'}); const data=await decodeStored(r);
Formats: IG2/IG3 Memo specifications and ECHO/NEXUS specs in repository. No global success rate is asserted; diagnostics are measured per recovery. Existing RPC archival retention and rate limits apply. No security audit or funded wallet test implied. 

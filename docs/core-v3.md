# Core V3

iNGRAiVE CORE V3 / IG3
Mainnet Memo protocol, experimental. 64 KiB raw cap, 65,580 stored bytes including optional encryption overhead. All content is stored in finalized Memo transactions, not off-chain file storage.
IG3C|index|canonical-base64 (640 raw stored bytes except last fragment)
IG3I|page-index|previous-index-signature-or--|fragment-signature|... (up to eight, in ascending order)
IG3M|fragment-count|stored-length|lowercase-SHA256|last-index-signature|base64-UTF8-name|base64-UTF8-MIME|flags
All referenced transactions must be successful, finalized, same fee payer and contain exactly one Memo. Index pages are chained backwards; fragments are fetched in groups of six and checked for unique signatures, index, length and stored digest. Flags n, g, e, ge use the IG2 gzip and encryption scheme. Maximum raw decoded length 65,536. IG2 unchanged.
Writer approves each transaction individually, uses an explicit compute-unit limit for IG3 Memo, simulates before broadcast, preserves exact signed pending bytes and resumes under Web Locks. Fees vary. No dedicated program.
IGB1 bundles: uint32 big-endian directory byte length, UTF-8 JSON {format:"IGB1",files:[{path,size},...]}, concatenated exact file bytes. 1–32 unique safe relative paths. Raw limit includes header. No automatic execution or filesystem extraction.
Archive schema currently caps indexed stored bytes at 16,428; larger records can use direct Signal links. Benchmarks are synthetic until a funded-wallet demonstration is completed. Archival RPC availability and rate limits affect recovery.

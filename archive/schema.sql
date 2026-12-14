-- Apply once to the dedicated archive database. No artifact data or credentials are indexed.
CREATE TABLE IF NOT EXISTS engravings (
 signature text PRIMARY KEY CHECK(length(signature) BETWEEN 64 AND 88),
 owner text NOT NULL, digest text NOT NULL, name text NOT NULL, mime text NOT NULL,
 flags text NOT NULL, stored_bytes integer NOT NULL,
 category text NOT NULL CHECK(category IN ('artifact','source','identity','app','game')),
 previous text REFERENCES engravings(signature), created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(stored_bytes BETWEEN 1 AND 16428), CHECK(flags IN ('n','g','e','ge'))
);
CREATE INDEX IF NOT EXISTS engravings_recent ON engravings(created_at DESC);
CREATE INDEX IF NOT EXISTS engravings_owner ON engravings(owner);
CREATE INDEX IF NOT EXISTS engravings_digest ON engravings(digest);

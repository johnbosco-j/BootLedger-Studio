CREATE TABLE release_receipts (id TEXT PRIMARY KEY, created INTEGER NOT NULL, mode TEXT NOT NULL, verdict TEXT NOT NULL, checks INTEGER NOT NULL, issues INTEGER NOT NULL, fingerprint TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX release_receipts_created ON release_receipts(created);
